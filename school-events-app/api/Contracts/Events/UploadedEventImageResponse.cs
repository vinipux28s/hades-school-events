namespace api.Contracts.Events;

public sealed record UploadedEventImageResponse(
    string PublicId,
    string Url);
