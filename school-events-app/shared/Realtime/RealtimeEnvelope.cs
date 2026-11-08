using System.Text.Json;

namespace shared.Realtime;

public sealed record RealtimeEnvelope(
    string EventName,
    JsonElement Payload);
