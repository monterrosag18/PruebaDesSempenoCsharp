using Microsoft.EntityFrameworkCore;
using RentalPlatform.Api.Modules.Bookings;
using RentalPlatform.Api.Modules.Favorites;
using RentalPlatform.Api.Modules.Identity;
using RentalPlatform.Api.Modules.Kyc;
using RentalPlatform.Api.Modules.Notifications;
using RentalPlatform.Api.Modules.Properties;

namespace RentalPlatform.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<RentalProperty> Properties => Set<RentalProperty>();
    public DbSet<Booking> Bookings => Set<Booking>();
    public DbSet<Favorite> Favorites => Set<Favorite>();
    public DbSet<KycVerification> KycVerifications => Set<KycVerification>();
    public DbSet<Notification> Notifications => Set<Notification>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AppUser>()
            .HasIndex(user => user.Email)
            .IsUnique();

        modelBuilder.Entity<RentalProperty>()
            .Property(property => property.PricePerNight)
            .HasPrecision(12, 2);

        modelBuilder.Entity<Booking>()
            .Property(booking => booking.TotalPrice)
            .HasPrecision(12, 2);

        modelBuilder.Entity<KycVerification>()
            .Property(kyc => kyc.ConfidenceScore)
            .HasPrecision(5, 2);

        modelBuilder.Entity<Favorite>()
            .HasIndex(favorite => new { favorite.UserId, favorite.PropertyId })
            .IsUnique();
    }
}