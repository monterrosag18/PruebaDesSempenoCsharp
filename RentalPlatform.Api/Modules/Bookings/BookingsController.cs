using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RentalPlatform.Api.Common;
using RentalPlatform.Api.Data;
using RentalPlatform.Api.Modules.Notifications;

namespace RentalPlatform.Api.Modules.Bookings;

[ApiController]
[Route("api/bookings")]
public class BookingsController(AppDbContext dbContext) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<BookingResponse>> Create(CreateBookingRequest request)
    {
        if (request.CheckOutDate <= request.CheckInDate)
        {
            return BadRequest("Check-out date must be after check-in date.");
        }

        var property = await dbContext.Properties
            .FirstOrDefaultAsync(property => property.Id == request.PropertyId && property.IsActive);

        if (property is null)
        {
            return NotFound("Property not found.");
        }

        var guest = await dbContext.Users.FirstOrDefaultAsync(user => user.Id == request.GuestId);

        if (guest is null)
        {
            return NotFound("Guest not found.");
        }

        if (guest.Role != UserRole.Guest)
        {
            return BadRequest("Only guests can create bookings.");
        }

        if (guest.KycStatus != KycStatus.Approved)
        {
            return BadRequest("KYC must be approved before the first booking can be completed.");
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        // Standard interval-overlap check: existingStart < requestedEnd && requestedStart < existingEnd.
        var hasOverlap = await dbContext.Bookings.AnyAsync(booking =>
            booking.PropertyId == request.PropertyId &&
            (booking.Status == BookingStatus.Pending || booking.Status == BookingStatus.Confirmed) &&
            booking.CheckInDate < request.CheckOutDate &&
            request.CheckInDate < booking.CheckOutDate);

        if (hasOverlap)
        {
            return Conflict("The property is not available for the selected dates.");
        }

        var nights = request.CheckOutDate.DayNumber - request.CheckInDate.DayNumber;
        var booking = new Booking
        {
            PropertyId = property.Id,
            GuestId = guest.Id,
            CheckInDate = request.CheckInDate,
            CheckOutDate = request.CheckOutDate,
            TotalPrice = property.PricePerNight * nights,
            Status = BookingStatus.Confirmed
        };

        var notification = new Notification
        {
            UserId = guest.Id,
            Type = NotificationType.BookingConfirmed,
            Title = "Booking confirmed",
            Message = $"Your stay at {property.Title} is confirmed from {booking.CheckInDate} to {booking.CheckOutDate}."
        };

        dbContext.Bookings.Add(booking);
        dbContext.Notifications.Add(notification);

        await dbContext.SaveChangesAsync();
        await transaction.CommitAsync();

        return CreatedAtAction(nameof(GetById), new { id = booking.Id }, ToResponse(booking));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<BookingResponse>> GetById(Guid id)
    {
        var booking = await dbContext.Bookings
            .AsNoTracking()
            .FirstOrDefaultAsync(booking => booking.Id == id);

        if (booking is null)
        {
            return NotFound();
        }

        return Ok(ToResponse(booking));
    }

    [HttpGet("guest/{guestId:guid}")]
    public async Task<ActionResult<List<BookingResponse>>> GetByGuest(Guid guestId)
    {
        var bookings = await dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.GuestId == guestId)
            .OrderByDescending(booking => booking.CreatedAtUtc)
            .Select(booking => ToResponse(booking))
            .ToListAsync();

        return Ok(bookings);
    }

    [HttpGet("property/{propertyId:guid}")]
    public async Task<ActionResult<List<BookingResponse>>> GetByProperty(Guid propertyId)
    {
        var bookings = await dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.PropertyId == propertyId)
            .OrderBy(booking => booking.CheckInDate)
            .Select(booking => ToResponse(booking))
            .ToListAsync();

        return Ok(bookings);
    }

    private static BookingResponse ToResponse(Booking booking)
    {
        return new BookingResponse(
            booking.Id,
            booking.PropertyId,
            booking.GuestId,
            booking.CheckInDate,
            booking.CheckOutDate,
            booking.CheckInTime,
            booking.CheckOutTime,
            booking.TotalPrice,
            booking.Status);
    }
}

public record CreateBookingRequest(Guid PropertyId, Guid GuestId, DateOnly CheckInDate, DateOnly CheckOutDate);

public record BookingResponse(
    Guid Id,
    Guid PropertyId,
    Guid GuestId,
    DateOnly CheckInDate,
    DateOnly CheckOutDate,
    TimeOnly CheckInTime,
    TimeOnly CheckOutTime,
    decimal TotalPrice,
    BookingStatus Status);
