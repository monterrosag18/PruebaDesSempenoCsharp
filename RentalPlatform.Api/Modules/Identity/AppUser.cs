using RentalPlatform.Api.Common;

namespace RentalPlatform.Api.Modules.Identity;

public class AppUser
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public string FullName { get; set; } = string.Empty;

    public string Email { get; set; } = string.Empty;

    public UserRole Role { get; set; }

    public KycStatus KycStatus { get; set; } = KycStatus.NotStarted;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}