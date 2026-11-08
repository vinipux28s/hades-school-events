using System.Text.Json;
using shared.Realtime;
using StackExchange.Redis;

namespace api.Services.Notifications;

public interface IUserRealtimePublisher
{
    Task PublishRoleUpdatedAsync(
        Guid userId,
        string previousRole,
        string currentRole,
        CancellationToken cancellationToken);
}

public sealed class RedisUserRealtimePublisher(IConnectionMultiplexer redisConnection) : IUserRealtimePublisher
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly ISubscriber _subscriber = redisConnection.GetSubscriber();

    public Task PublishRoleUpdatedAsync(
        Guid userId,
        string previousRole,
        string currentRole,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var message = JsonSerializer.Serialize(
            new
            {
                eventName = RealtimeEventNames.RoleUpdated,
                payload = new
                {
                    previousRole,
                    currentRole,
                    updatedAtUtc = DateTimeOffset.UtcNow
                }
            },
            JsonOptions);

        return _subscriber.PublishAsync(
            RedisChannel.Literal(RealtimeChannelNames.UserNotifications(userId)),
            message);
    }
}
