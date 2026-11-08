using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using api.Contracts.Auth;
using api.Data;
using api.Services.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace api.Controllers;

[ApiController]
[Route("api/users")]
[Authorize]
public sealed class UsersController(
    SchoolEventsDbContext dbContext,
    IAuthService authService,
    TimeProvider timeProvider) : ControllerBase
{
    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly IAuthService _authService = authService;
    private readonly TimeProvider _timeProvider = timeProvider;

    [HttpGet("me")]
    [ProducesResponseType<AuthenticatedUserResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AuthenticatedUserResponse>> GetProfile(CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var user = await _dbContext.Users
            .AsNoTracking()
            .Include(existingUser => existingUser.Identities)
            .SingleOrDefaultAsync(existingUser => existingUser.Id == userId, cancellationToken);

        if (user is null)
        {
            return NotFound();
        }

        return Ok(ToAuthenticatedUserResponse(user));
    }

    [HttpPut("me")]
    [ProducesResponseType<AuthResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AuthResponse>> UpdateProfile(
        [FromBody] UpdateProfileRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var user = await _dbContext.Users
            .Include(existingUser => existingUser.Identities)
            .SingleOrDefaultAsync(existingUser => existingUser.Id == userId, cancellationToken);

        if (user is null)
        {
            return NotFound();
        }

        var nextDisplayName = request.DisplayName.Trim();
        if (user.DisplayName == nextDisplayName)
        {
            return Ok(await _authService.CreateAuthResponseForUserAsync(user, cancellationToken));
        }

        user.DisplayName = nextDisplayName;
        user.UpdatedAtUtc = _timeProvider.GetUtcNow();
        await _dbContext.SaveChangesAsync(cancellationToken);

        return Ok(await _authService.CreateAuthResponseForUserAsync(user, cancellationToken));
    }

    private Guid GetAuthenticatedUserId()
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);

        if (!Guid.TryParse(userIdValue, out var userId))
        {
            throw new InvalidOperationException("Authenticated user identifier is missing.");
        }

        return userId;
    }

    private static AuthenticatedUserResponse ToAuthenticatedUserResponse(Data.Entities.User user)
    {
        return new AuthenticatedUserResponse(
            user.Id,
            user.Email,
            user.DisplayName,
            user.Role,
            user.Identities.Select(identity => identity.Provider).Distinct().ToArray());
    }
}
