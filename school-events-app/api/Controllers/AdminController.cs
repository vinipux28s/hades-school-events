using api.Contracts.Admin;
using api.Data;
using api.Data.Enums;
using api.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace api.Controllers;

[ApiController]
[Route("api/admin/users")]
[Authorize(Roles = RoleNames.SuperAdmin)]
public sealed class AdminController(
    SchoolEventsDbContext dbContext,
    TimeProvider timeProvider) : ControllerBase
{
    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly TimeProvider _timeProvider = timeProvider;

    [HttpPost("promote")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> PromoteUser(
        [FromBody] PromoteUserRequest request,
        CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await _dbContext.Users
            .SingleOrDefaultAsync(existingUser => existingUser.Email == normalizedEmail, cancellationToken);

        if (user is null)
        {
            return NotFound();
        }

        if (user.Role == UserRole.Organizer)
        {
            return NoContent();
        }

        if (user.Role == UserRole.SuperAdmin)
        {
            return Conflict("SuperAdmin accounts cannot be downgraded through the promotion endpoint.");
        }

        user.Role = UserRole.Organizer;
        user.UpdatedAtUtc = _timeProvider.GetUtcNow();

        await _dbContext.SaveChangesAsync(cancellationToken);

        return NoContent();
    }
}
