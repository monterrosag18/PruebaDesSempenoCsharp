using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RentalPlatform.Api.Common;
using RentalPlatform.Api.Data;

namespace RentalPlatform.Api.Modules.Properties;

[ApiController]
[Route("api/properties")]
public class PropertiesController(AppDbContext dbContext) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<PropertyResponse>> Create(CreatePropertyRequest request)
    {
        if (request.PricePerNight <= 0)
        {
            return BadRequest("Price per night must be greater than zero.");
        }

        var property = new RentalProperty
        {
            OwnerId = request.OwnerId,
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            City = request.City.Trim(),
            Country = string.IsNullOrWhiteSpace(request.Country) ? "Colombia" : request.Country.Trim(),
            Address = request.Address.Trim(),
            PricePerNight = request.PricePerNight
        };

        dbContext.Properties.Add(property);
        await dbContext.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = property.Id }, ToResponse(property));
    }

    [HttpGet]
    public async Task<ActionResult<List<PropertyResponse>>> Search(
        [FromQuery] string? city,
        [FromQuery] DateOnly? checkInDate,
        [FromQuery] DateOnly? checkOutDate,
        [FromQuery] bool includeInactive = false)
    {
        if (checkInDate.HasValue && checkOutDate.HasValue && checkOutDate <= checkInDate)
        {
            return BadRequest("Check-out date must be after check-in date.");
        }

        var query = dbContext.Properties.AsNoTracking();

        if (!includeInactive)
        {
            query = query.Where(property => property.IsActive);
        }

        if (!string.IsNullOrWhiteSpace(city))
        {
            query = query.Where(property => EF.Functions.ILike(property.City, $"%{city.Trim()}%"));
        }

        if (checkInDate.HasValue && checkOutDate.HasValue)
        {
            var start = checkInDate.Value;
            var end = checkOutDate.Value;

            query = query.Where(property =>
                !dbContext.Bookings.Any(booking =>
                    booking.PropertyId == property.Id &&
                    (booking.Status == BookingStatus.Pending || booking.Status == BookingStatus.Confirmed) &&
                    booking.CheckInDate < end &&
                    start < booking.CheckOutDate));
        }

        var properties = await query
            .OrderBy(property => property.City)
            .ThenBy(property => property.PricePerNight)
            .Select(property => ToResponse(property))
            .ToListAsync();

        return Ok(properties);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PropertyResponse>> GetById(Guid id)
    {
        var property = await dbContext.Properties
            .AsNoTracking()
            .FirstOrDefaultAsync(property => property.Id == id && property.IsActive);

        if (property is null)
        {
            return NotFound();
        }

        return Ok(ToResponse(property));
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, UpdatePropertyRequest request)
    {
        var property = await dbContext.Properties.FirstOrDefaultAsync(property => property.Id == id);

        if (property is null)
        {
            return NotFound();
        }

        if (request.PricePerNight <= 0)
        {
            return BadRequest("Price per night must be greater than zero.");
        }

        property.Title = request.Title.Trim();
        property.Description = request.Description.Trim();
        property.City = request.City.Trim();
        property.Country = string.IsNullOrWhiteSpace(request.Country) ? "Colombia" : request.Country.Trim();
        property.Address = request.Address.Trim();
        property.PricePerNight = request.PricePerNight;
        property.IsActive = request.IsActive;

        await dbContext.SaveChangesAsync();

        return NoContent();
    }

    private static PropertyResponse ToResponse(RentalProperty property)
    {
        return new PropertyResponse(
            property.Id,
            property.OwnerId,
            property.Title,
            property.Description,
            property.City,
            property.Country,
            property.Address,
            property.PricePerNight,
            property.IsActive);
    }
}

public record CreatePropertyRequest(
    Guid OwnerId,
    string Title,
    string Description,
    string City,
    string? Country,
    string Address,
    decimal PricePerNight);

public record UpdatePropertyRequest(
    string Title,
    string Description,
    string City,
    string? Country,
    string Address,
    decimal PricePerNight,
    bool IsActive);

public record PropertyResponse(
    Guid Id,
    Guid OwnerId,
    string Title,
    string Description,
    string City,
    string Country,
    string Address,
    decimal PricePerNight,
    bool IsActive);
