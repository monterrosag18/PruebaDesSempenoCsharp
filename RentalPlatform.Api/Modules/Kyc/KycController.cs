using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RentalPlatform.Api.Common;
using RentalPlatform.Api.Data;

namespace RentalPlatform.Api.Modules.Kyc;

[ApiController]
[Route("api/kyc")]
public class KycController(AppDbContext dbContext) : ControllerBase
{
    [HttpPost("validate")]
    public async Task<ActionResult<KycResponse>> Validate(ValidateKycRequest request)
    {
        var user = await dbContext.Users.FirstOrDefaultAsync(user => user.Id == request.UserId);

        if (user is null)
        {
            return NotFound("User not found.");
        }

        if (user.Role != UserRole.Guest)
        {
            return BadRequest("Only guests require KYC validation before booking.");
        }

        var hasRequiredData =
            !string.IsNullOrWhiteSpace(request.FirstName) &&
            !string.IsNullOrWhiteSpace(request.LastName) &&
            !string.IsNullOrWhiteSpace(request.DocumentNumber) &&
            request.BirthDate.HasValue;

        var status = ResolveStatus(hasRequiredData, request.ConfidenceScore);

        // Simulated provider response for the MVP; swap this boundary for a real OCR/AI service later.
        var verification = new KycVerification
        {
            UserId = user.Id,
            ExtractedFirstName = request.FirstName.Trim(),
            ExtractedLastName = request.LastName.Trim(),
            ExtractedDocumentNumber = request.DocumentNumber.Trim(),
            ExtractedBirthDate = request.BirthDate,
            ConfidenceScore = request.ConfidenceScore,
            Status = status,
            ProviderName = "SimulatedAI"
        };

        user.KycStatus = status;

        dbContext.KycVerifications.Add(verification);
        await dbContext.SaveChangesAsync();

        return Ok(new KycResponse(
            verification.Id,
            verification.UserId,
            verification.Status,
            verification.ConfidenceScore,
            verification.ProviderName));
    }

    private static KycStatus ResolveStatus(bool hasRequiredData, decimal confidenceScore)
    {
        if (!hasRequiredData)
        {
            return KycStatus.Rejected;
        }

        if (confidenceScore >= 0.80m)
        {
            return KycStatus.Approved;
        }

        if (confidenceScore >= 0.50m)
        {
            return KycStatus.ReviewRequired;
        }

        return KycStatus.Rejected;
    }
}

public record ValidateKycRequest(
    Guid UserId,
    string FirstName,
    string LastName,
    string DocumentNumber,
    DateOnly? BirthDate,
    decimal ConfidenceScore);

public record KycResponse(
    Guid Id,
    Guid UserId,
    KycStatus Status,
    decimal ConfidenceScore,
    string ProviderName);
