using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RentalPlatform.Api.Common;
using RentalPlatform.Api.Data;

namespace RentalPlatform.Api.Modules.Favorites;

[ApiController]
[Route("api/favorites")]
public class FavoritesController(AppDbContext dbContext) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<FavoriteResponse>> Add(AddFavoriteRequest request)
    {
        var user = await dbContext.Users.FirstOrDefaultAsync(user => user.Id == request.UserId);

        if (user is null)
        {
            return NotFound("User not found.");
        }

        if (user.Role != UserRole.Guest)
        {
            return BadRequest("Only guests can save favorite properties.");
        }

        var property = await dbContext.Properties
            .AsNoTracking()
            .FirstOrDefaultAsync(property => property.Id == request.PropertyId && property.IsActive);

        if (property is null)
        {
            return NotFound("Property not found.");
        }

        var alreadyExists = await dbContext.Favorites.AnyAsync(favorite =>
            favorite.UserId == request.UserId &&
            favorite.PropertyId == request.PropertyId);

        if (alreadyExists)
        {
            return Conflict("This property is already in the user's wishlist.");
        }

        var favorite = new Favorite
        {
            UserId = request.UserId,
            PropertyId = request.PropertyId
        };

        dbContext.Favorites.Add(favorite);
        await dbContext.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetByUser),
            new { userId = favorite.UserId },
            new FavoriteResponse(
                favorite.Id,
                favorite.UserId,
                property.Id,
                property.Title,
                property.City,
                property.Country,
                property.PricePerNight));
    }

    [HttpGet("user/{userId:guid}")]
    public async Task<ActionResult<List<FavoriteResponse>>> GetByUser(Guid userId)
    {
        var userExists = await dbContext.Users.AnyAsync(user => user.Id == userId);

        if (!userExists)
        {
            return NotFound("User not found.");
        }

        var favorites = await dbContext.Favorites
            .AsNoTracking()
            .Where(favorite => favorite.UserId == userId)
            .Join(
                dbContext.Properties.AsNoTracking(),
                favorite => favorite.PropertyId,
                property => property.Id,
                (favorite, property) => new { favorite, property })
            .OrderBy(row => row.property.City)
            .ThenBy(row => row.property.PricePerNight)
            .Select(row => new FavoriteResponse(
                row.favorite.Id,
                row.favorite.UserId,
                row.property.Id,
                row.property.Title,
                row.property.City,
                row.property.Country,
                row.property.PricePerNight))
            .ToListAsync();

        return Ok(favorites);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Remove(Guid id)
    {
        var favorite = await dbContext.Favorites.FirstOrDefaultAsync(favorite => favorite.Id == id);

        if (favorite is null)
        {
            return NotFound();
        }

        dbContext.Favorites.Remove(favorite);
        await dbContext.SaveChangesAsync();

        return NoContent();
    }
}

public record AddFavoriteRequest(Guid UserId, Guid PropertyId);

public record FavoriteResponse(
    Guid Id,
    Guid UserId,
    Guid PropertyId,
    string PropertyTitle,
    string City,
    string Country,
    decimal PricePerNight);
