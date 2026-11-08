namespace shared.Realtime;

public static class RealtimeChannelNames
{
    public const string EventsTelemetry = "events:telemetry";

    public static string UserNotifications(Guid userId) => $"user:notifications:{userId}";
}
