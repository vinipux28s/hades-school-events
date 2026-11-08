using api.Contracts.Admin;
using api.Data;
using api.Data.Enums;
using api.Security;
using api.Services.Auth;
using api.Services;
using api.Services.Notifications;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace api.Controllers;

[ApiController]
[Route("api/admin/users")]
[Authorize(Roles = RoleNames.SuperAdmin)]
public sealed class AdminController(
    SchoolEventsDbContext dbContext,
    IUserRoleCache userRoleCache,
    INotificationOutbox notificationOutbox,
    IUserRealtimePublisher userRealtimePublisher,
    AdminMaintenanceService maintenanceService,
    TimeProvider timeProvider) : ControllerBase
{
    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly IUserRoleCache _userRoleCache = userRoleCache;
    private readonly INotificationOutbox _notificationOutbox = notificationOutbox;
    private readonly IUserRealtimePublisher _userRealtimePublisher = userRealtimePublisher;
    private readonly AdminMaintenanceService _maintenanceService = maintenanceService;
    private readonly TimeProvider _timeProvider = timeProvider;

    [HttpGet("~/api/admin/maintenance")]
    public async Task<ActionResult<AdminMaintenanceReport>> GetMaintenanceReport(CancellationToken cancellationToken) =>
        Ok(await _maintenanceService.GetReportAsync(cancellationToken));

    [HttpGet]
    [ProducesResponseType<IReadOnlyCollection<AdminUserResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyCollection<AdminUserResponse>>> GetUsers(
        [FromQuery] string? query,
        CancellationToken cancellationToken)
    {
        IQueryable<Data.Entities.User> usersQuery = _dbContext.Users.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(query))
        {
            var normalizedQuery = $"%{query.Trim()}%";
            usersQuery = usersQuery.Where(user =>
                EF.Functions.ILike(user.DisplayName, normalizedQuery)
                || EF.Functions.ILike(user.Email, normalizedQuery));
        }

        var users = await usersQuery
            .AsNoTracking()
            .OrderBy(user => user.Role)
            .ThenBy(user => user.DisplayName)
            .ThenBy(user => user.Email)
            .Select(user => AdminUserResponse.FromEntity(user))
            .ToListAsync(cancellationToken);

        return Ok(users);
    }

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
        await _userRoleCache.RemoveAsync(user.Id, cancellationToken);
        await _userRealtimePublisher.PublishRoleUpdatedAsync(
            user.Id,
            UserRole.Student.ToString(),
            UserRole.Organizer.ToString(),
            cancellationToken);
        await EnqueueRoleChangeNotificationAsync(
            user,
            UserRole.Student,
            UserRole.Organizer,
            cancellationToken);

        return NoContent();
    }

    [HttpPut("{id:guid}/role")]
    [ProducesResponseType<AdminUserResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<AdminUserResponse>> SetUserRole(
        Guid id,
        [FromBody] SetUserRoleRequest request,
        CancellationToken cancellationToken)
    {
        var user = await _dbContext.Users.FirstOrDefaultAsync(existingUser => existingUser.Id == id, cancellationToken);
        if (user is null)
        {
            return NotFound();
        }

        if (user.Role == UserRole.SuperAdmin)
        {
            return Conflict("SuperAdmin accounts cannot be reassigned.");
        }

        if (user.Id == GetAuthenticatedUserId())
        {
            return Conflict("You cannot change your own role.");
        }

        if (request.Role == UserRole.SuperAdmin)
        {
            return BadRequest("SuperAdmin role assignment is not supported through this endpoint.");
        }

        if (user.Role == request.Role)
        {
            return Ok(AdminUserResponse.FromEntity(user));
        }

        var previousRole = user.Role;
        user.Role = request.Role;
        user.UpdatedAtUtc = _timeProvider.GetUtcNow();
        await _dbContext.SaveChangesAsync(cancellationToken);
        await _userRoleCache.RemoveAsync(user.Id, cancellationToken);
        await _userRealtimePublisher.PublishRoleUpdatedAsync(
            user.Id,
            previousRole.ToString(),
            request.Role.ToString(),
            cancellationToken);
        await EnqueueRoleChangeNotificationAsync(
            user,
            previousRole,
            request.Role,
            cancellationToken);

        return Ok(AdminUserResponse.FromEntity(user));
    }

    private async Task EnqueueRoleChangeNotificationAsync(
        Data.Entities.User user,
        UserRole previousRole,
        UserRole currentRole,
        CancellationToken cancellationToken)
    {
        var currentRoleLabel = FormatRoleLabel(currentRole);
        await _notificationOutbox.EnqueueAsync(
            new OutboxNotificationRequest(
                NotificationJobType.UserRoleUpdated,
                "Role updated",
                $"Your role has been updated to {currentRoleLabel}.",
                $"user:{user.Id}:role-updated:{user.UpdatedAtUtc.ToUnixTimeMilliseconds()}",
                user.Id,
                Payload: new
                {
                    previousRole = previousRole.ToString(),
                    currentRole = currentRole.ToString(),
                    currentRoleLabel
                }),
            cancellationToken);
    }

    private static string FormatRoleLabel(UserRole role)
    {
        return role switch
        {
            UserRole.Student => "Student",
            UserRole.Organizer => "Organizer",
            UserRole.SuperAdmin => "Super Admin",
            _ => role.ToString()
        };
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
}
