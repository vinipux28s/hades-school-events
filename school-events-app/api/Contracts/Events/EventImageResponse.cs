namespace api.Contracts.Events;

public sealed record EventImageResponse(
    Guid Id,
    string Url,
    string PublicId,
    int DisplayOrder);
