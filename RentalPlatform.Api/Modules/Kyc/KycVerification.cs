using RentalPlatform.Api.Common;

namespace RentalPlatform.Api.Modules.Kyc;

public class KycVerification
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid UserId { get; set; }

    public string ExtractedFirstName { get; set; } = string.Empty;

    public string ExtractedLastName { get; set; } = string.Empty;

    public string ExtractedDocumentNumber { get; set; } = string.Empty;

    public DateOnly? ExtractedBirthDate { get; set; }

    public decimal ConfidenceScore { get; set; }

    public KycStatus Status { get; set; } = KycStatus.Pending;

    public string ProviderName { get; set; } = "SimulatedAI";

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}