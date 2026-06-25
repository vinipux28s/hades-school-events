using Amazon;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using api.Options;
using Microsoft.Extensions.Options;

namespace api.Services.EventImages;

public sealed class S3EventImageStorage(IOptions<S3StorageOptions> options) : IEventImageStorage
{
    private readonly S3StorageOptions _options = options.Value;

    public async Task<EventImageUploadResult> UploadAsync(
        Stream stream,
        string fileName,
        string contentType,
        CancellationToken cancellationToken)
    {
        var client = CreateClient();
        var objectKey = BuildObjectKey(fileName);

        var request = new PutObjectRequest
        {
            BucketName = _options.BucketName,
            Key = objectKey,
            InputStream = stream,
            AutoCloseStream = false,
            ContentType = contentType
        };

        await client.PutObjectAsync(request, cancellationToken);
        return new EventImageUploadResult(objectKey);
    }

    public async Task<EventImageDownloadResult?> DownloadAsync(string objectKey, CancellationToken cancellationToken)
    {
        var client = CreateClient();

        try
        {
            using var response = await client.GetObjectAsync(_options.BucketName, objectKey, cancellationToken);
            var memoryStream = new MemoryStream();
            await response.ResponseStream.CopyToAsync(memoryStream, cancellationToken);
            memoryStream.Position = 0;

            return new EventImageDownloadResult(
                memoryStream,
                string.IsNullOrWhiteSpace(response.Headers.ContentType) ? "application/octet-stream" : response.Headers.ContentType);
        }
        catch (AmazonS3Exception exception) when (exception.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return null;
        }
    }

    public async Task DeleteAsync(string objectKey, CancellationToken cancellationToken)
    {
        var client = CreateClient();
        await client.DeleteObjectAsync(_options.BucketName, objectKey, cancellationToken);
    }

    private IAmazonS3 CreateClient()
    {
        if (string.IsNullOrWhiteSpace(_options.BucketName) ||
            string.IsNullOrWhiteSpace(_options.Region) ||
            string.IsNullOrWhiteSpace(_options.AccessKeyId) ||
            string.IsNullOrWhiteSpace(_options.SecretAccessKey))
        {
            throw new InvalidOperationException(
                "S3 storage is not configured. Set Storage__S3__BucketName, Storage__S3__Region, Storage__S3__AccessKeyId, and Storage__S3__SecretAccessKey.");
        }

        return new AmazonS3Client(
            new BasicAWSCredentials(_options.AccessKeyId, _options.SecretAccessKey),
            new AmazonS3Config
            {
                RegionEndpoint = RegionEndpoint.GetBySystemName(_options.Region)
            });
    }

    private string BuildObjectKey(string fileName)
    {
        var extension = Path.GetExtension(fileName)?.Trim().ToLowerInvariant() ?? string.Empty;
        var safeExtension = extension is ".jpg" or ".jpeg" or ".png" or ".webp" ? extension : string.Empty;
        var prefix = NormalizePrefix(_options.KeyPrefix);
        return $"{prefix}{DateTime.UtcNow:yyyy/MM}/{Guid.NewGuid():N}{safeExtension}";
    }

    private static string NormalizePrefix(string? prefix)
    {
        if (string.IsNullOrWhiteSpace(prefix))
        {
            return "events/";
        }

        return $"{prefix.Trim().Trim('/')}/";
    }
}