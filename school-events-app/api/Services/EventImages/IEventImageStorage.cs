namespace api.Services.EventImages;

public interface IEventImageStorage
{
    Task<EventImageUploadResult> UploadAsync(
        Stream stream,
        string fileName,
        string contentType,
        CancellationToken cancellationToken);

    Task<EventImageDownloadResult?> DownloadAsync(string objectKey, CancellationToken cancellationToken);

    Task DeleteAsync(string objectKey, CancellationToken cancellationToken);
}

public sealed record EventImageUploadResult(string ObjectKey);

public sealed record EventImageDownloadResult(Stream Stream, string ContentType);