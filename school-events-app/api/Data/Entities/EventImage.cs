namespace api.Data.Entities;

public sealed class EventImage
{
    public Guid Id { get; set; }

    public Guid EventId { get; set; }

    public string PublicId { get; set; } = string.Empty;

    public string Url { get; set; } = string.Empty;

    public int SortOrder { get; set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public SchoolEvent Event { get; set; } = null!;
}
