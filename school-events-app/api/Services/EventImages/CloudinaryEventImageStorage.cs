using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using api.Options;
using Microsoft.Extensions.Options;

namespace api.Services.EventImages;

public sealed class CloudinaryEventImageStorage(IOptions<CloudinaryOptions> options) : IEventImageStorage
{
    private readonly CloudinaryOptions _options = options.Value;

    public async Task<EventImageUploadResult> UploadAsync(
        Stream stream,
        string fileName,
        string contentType,
        CancellationToken cancellationToken)
    {
        var cloudinary = CreateClient();
        var uploadParams = new ImageUploadParams
        {
            File = new FileDescription(fileName, stream),
            Folder = NormalizeFolder(_options.Folder),
            UseFilename = false,
            UniqueFilename = true,
            Overwrite = false
        };

        var uploadResult = await cloudinary.UploadAsync(uploadParams, cancellationToken);
        if (uploadResult.Error is not null)
        {
            throw new InvalidOperationException(uploadResult.Error.Message);
        }

        var publicId = uploadResult.PublicId;
        var url = uploadResult.SecureUrl?.ToString();
        if (string.IsNullOrWhiteSpace(publicId) || string.IsNullOrWhiteSpace(url))
        {
            throw new InvalidOperationException("Cloudinary upload succeeded without returning a public ID and secure URL.");
        }

        return new EventImageUploadResult(publicId, url);
    }

    public async Task DeleteAsync(string publicId, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(publicId))
        {
            return;
        }

        var cloudinary = CreateClient();
        var deleteResult = await cloudinary.DestroyAsync(new DeletionParams(publicId));
        if (deleteResult.Error is not null)
        {
            throw new InvalidOperationException(deleteResult.Error.Message);
        }
    }

    private Cloudinary CreateClient()
    {
        if (string.IsNullOrWhiteSpace(_options.CloudName) ||
            string.IsNullOrWhiteSpace(_options.ApiKey) ||
            string.IsNullOrWhiteSpace(_options.ApiSecret))
        {
            throw new InvalidOperationException(
                "Cloudinary storage is not configured. Set Storage__Cloudinary__CloudName, Storage__Cloudinary__ApiKey, and Storage__Cloudinary__ApiSecret.");
        }

        var account = new Account(_options.CloudName, _options.ApiKey, _options.ApiSecret);
        return new Cloudinary(account)
        {
            Api = { Secure = true }
        };
    }

    private static string? NormalizeFolder(string? folder)
    {
        if (string.IsNullOrWhiteSpace(folder))
        {
            return "events";
        }

        return folder.Trim().Trim('/');
    }
}
