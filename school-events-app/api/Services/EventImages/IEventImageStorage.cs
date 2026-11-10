namespace api.Services.EventImages;

public interface IEventImageStorage
{
    Task<EventImageUploadResult> UploadAsync(
        Stream stream,
        string fileName,
        string contentType,
        CancellationToken cancellationToken);

    Task DeleteAsync(string publicId, CancellationToken cancellationToken);
}

public sealed record EventImageUploadResult(string PublicId, string Url);
