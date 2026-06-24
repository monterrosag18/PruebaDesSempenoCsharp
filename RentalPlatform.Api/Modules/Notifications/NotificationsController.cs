using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RentalPlatform.Api.Data;

namespace RentalPlatform.Api.Modules.Notifications;

[ApiController]
[Route("api/notifications")]
public class NotificationsController(AppDbContext dbContext) : ControllerBase
{
    [HttpGet("user/{userId:guid}")]
    public async Task<ActionResult<List<NotificationResponse>>> GetByUser(Guid userId)
    {
        var userExists = await dbContext.Users.AnyAsync(user => user.Id == userId);

        if (!userExists)
        {
            return NotFound("User not found.");
        }

        var notifications = await dbContext.Notifications
            .AsNoTracking()
            .Where(notification => notification.UserId == userId)
            .OrderByDescending(notification => notification.CreatedAtUtc)
            .Select(notification => new NotificationResponse(
                notification.Id,
                notification.UserId,
                notification.Type.ToString(),
                notification.Title,
                notification.Message,
                notification.IsRead,
                notification.CreatedAtUtc))
            .ToListAsync();

        return Ok(notifications);
    }

    [HttpPatch("{id:guid}/read")]
    public async Task<IActionResult> MarkAsRead(Guid id)
    {
        var notification = await dbContext.Notifications
            .FirstOrDefaultAsync(notification => notification.Id == id);

        if (notification is null)
        {
            return NotFound();
        }

        notification.IsRead = true;
        await dbContext.SaveChangesAsync();

        return NoContent();
    }
}

public record NotificationResponse(
    Guid Id,
    Guid UserId,
    string Type,
    string Title,
    string Message,
    bool IsRead,
    DateTime CreatedAtUtc);