using RentalPlatform.Api.Common;

namespace RentalPlatform.Api.Modules.Bookings;

public class Booking
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid PropertyId { get; set; }

    public Guid GuestId { get; set; }

    public DateOnly CheckInDate { get; set; }

    public DateOnly CheckOutDate { get; set; }

    public TimeOnly CheckInTime { get; set; } = new(14, 0);

    public TimeOnly CheckOutTime { get; set; } = new(12, 0);

    public decimal TotalPrice { get; set; }

    public BookingStatus Status { get; set; } = BookingStatus.Pending;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}