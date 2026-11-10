using api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using StackExchange.Redis;

namespace api.Controllers;

[ApiController]
[Route("")]
public sealed class HealthController(
    SchoolEventsDbContext dbContext,
    IConnectionMultiplexer redisConnection) : ControllerBase
{
    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly IConnectionMultiplexer _redisConnection = redisConnection;

    [HttpGet("health")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public IActionResult GetHealth()
    {
        return Ok(new
        {
            status = "healthy",
            service = "school-events-api",
            timestampUtc = DateTimeOffset.UtcNow
        });
    }

    [HttpGet("ready")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> GetReadiness(CancellationToken cancellationToken)
    {
        var checks = new Dictionary<string, string>();

        try
        {
            var canConnect = await _dbContext.Database.CanConnectAsync(cancellationToken);
            checks["database"] = canConnect ? "ready" : "unavailable";
        }
        catch (Exception)
        {
            checks["database"] = "unavailable";
        }

        try
        {
            var latency = await _redisConnection.GetDatabase().PingAsync();
            checks["redis"] = latency >= TimeSpan.Zero ? "ready" : "unavailable";
        }
        catch (Exception)
        {
            checks["redis"] = "unavailable";
        }

        var isReady = checks.Values.All(status => status == "ready");
        var payload = new
        {
            status = isReady ? "ready" : "not_ready",
            service = "school-events-api",
            checks,
            timestampUtc = DateTimeOffset.UtcNow
        };

        return isReady ? Ok(payload) : StatusCode(StatusCodes.Status503ServiceUnavailable, payload);
    }
}
