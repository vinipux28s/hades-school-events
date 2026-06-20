using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using api.Contracts.Events;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using api.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace api.Controllers;

[ApiController]
[Route("api/events")]
public sealed class EventsController(
    SchoolEventsDbContext dbContext,
    TimeProvider timeProvider) : ControllerBase
{
    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly TimeProvider _timeProvider = timeProvider;

    [HttpGet]
    [ProducesResponseType<IReadOnlyCollection<EventResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyCollection<EventResponse>>> GetEvents(
        [FromQuery] GetEventsRequest request,
        CancellationToken cancellationToken)
    {
        IQueryable<SchoolEvent> eventsQuery = _dbContext.Events.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            var normalizedName = $"%{request.Name.Trim()}%";
            eventsQuery = eventsQuery.Where(schoolEvent => EF.Functions.ILike(schoolEvent.Title, normalizedName));
        }

        if (!string.IsNullOrWhiteSpace(request.Category))
        {
            var normalizedCategory = $"%{request.Category.Trim()}%";
            eventsQuery = eventsQuery.Where(schoolEvent => EF.Functions.ILike(schoolEvent.Category, normalizedCategory));
        }

        if (request.StartDate.HasValue)
        {
            eventsQuery = eventsQuery.Where(schoolEvent => schoolEvent.StartsAtUtc >= request.StartDate.Value);
        }

        if (request.EndDate.HasValue)
        {
            eventsQuery = eventsQuery.Where(schoolEvent => schoolEvent.StartsAtUtc <= request.EndDate.Value);
        }

        var events = await eventsQuery
            .OrderBy(schoolEvent => schoolEvent.StartsAtUtc)
            .ThenBy(schoolEvent => schoolEvent.Id)
            .Select(schoolEvent => EventResponse.FromEntity(schoolEvent))
            .ToListAsync(cancellationToken);

        return Ok(events);
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType<EventResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> GetEvent(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .AsNoTracking()
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);

        if (schoolEvent is null)
        {
            return NotFound();
        }

        return Ok(EventResponse.FromEntity(schoolEvent));
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpPost]
    [ProducesResponseType<EventResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<EventResponse>> CreateEvent(
        [FromBody] UpsertEventRequest request,
        CancellationToken cancellationToken)
    {
        var now = _timeProvider.GetUtcNow();
        var schoolEvent = new SchoolEvent
        {
            Id = Guid.NewGuid(),
            OrganizerId = GetAuthenticatedUserId(),
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            Category = request.Category.Trim(),
            StartsAtUtc = request.StartsAtUtc,
            EndsAtUtc = request.EndsAtUtc,
            Location = NormalizeOptionalValue(request.Location),
            Capacity = request.Capacity,
            Status = request.Status,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        _dbContext.Events.Add(schoolEvent);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(nameof(GetEvent), new { id = schoolEvent.Id }, EventResponse.FromEntity(schoolEvent));
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpPut("{id:guid}")]
    [ProducesResponseType<EventResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> UpdateEvent(
        Guid id,
        [FromBody] UpsertEventRequest request,
        CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events.FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
        if (schoolEvent is null)
        {
            return NotFound();
        }

        schoolEvent.Title = request.Title.Trim();
        schoolEvent.Description = request.Description.Trim();
        schoolEvent.Category = request.Category.Trim();
        schoolEvent.StartsAtUtc = request.StartsAtUtc;
        schoolEvent.EndsAtUtc = request.EndsAtUtc;
        schoolEvent.Location = NormalizeOptionalValue(request.Location);
        schoolEvent.Capacity = request.Capacity;
        schoolEvent.Status = request.Status;
        schoolEvent.UpdatedAtUtc = _timeProvider.GetUtcNow();

        await _dbContext.SaveChangesAsync(cancellationToken);

        return Ok(EventResponse.FromEntity(schoolEvent));
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteEvent(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events.FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
        if (schoolEvent is null)
        {
            return NotFound();
        }

        _dbContext.Events.Remove(schoolEvent);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return NoContent();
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

    private static string? NormalizeOptionalValue(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}
