using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RentalPlatform.Api.Common;
using RentalPlatform.Api.Data;
using ClosedXML.Excel;

namespace RentalPlatform.Api.Modules.Reports;

[ApiController]
[Route("api/reports")]
public class ReportsController(AppDbContext dbContext) : ControllerBase
{
    [HttpGet("owner/{ownerId:guid}/dashboard")]
    public async Task<ActionResult<OwnerDashboardResponse>> GetOwnerDashboard(
        Guid ownerId,
        [FromQuery] DateOnly from,
        [FromQuery] DateOnly to)
    {
        if (to <= from)
        {
            return BadRequest("The 'to' date must be after the 'from' date.");
        }

        var properties = await dbContext.Properties
            .AsNoTracking()
            .Where(property => property.OwnerId == ownerId)
            .OrderBy(property => property.City)
            .ThenBy(property => property.Title)
            .ToListAsync();

        if (properties.Count == 0)
        {
            return NotFound("This owner does not have registered properties.");
        }

        var propertyIds = properties.Select(property => property.Id).ToList();

        var bookings = await dbContext.Bookings
            .AsNoTracking()
            .Where(booking =>
                propertyIds.Contains(booking.PropertyId) &&
                booking.Status == BookingStatus.Confirmed &&
                booking.CheckInDate < to &&
                from < booking.CheckOutDate)
            .ToListAsync();

        var periodDays = to.DayNumber - from.DayNumber;
        var totalPossibleNights = periodDays * properties.Count;

        var totalOccupiedNights = bookings.Sum(booking =>
            GetOverlapNights(from, to, booking.CheckInDate, booking.CheckOutDate));

        var totalIncome = bookings.Sum(booking => booking.TotalPrice);

        var occupancyRate = totalPossibleNights == 0
            ? 0
            : Math.Round((decimal)totalOccupiedNights / totalPossibleNights * 100, 2);

        var averageIncomePerOccupiedNight = totalOccupiedNights == 0
            ? 0
            : Math.Round(totalIncome / totalOccupiedNights, 2);

        var propertyMetrics = properties.Select(property =>
        {
            var propertyBookings = bookings
                .Where(booking => booking.PropertyId == property.Id)
                .ToList();

            var occupiedNights = propertyBookings.Sum(booking =>
                GetOverlapNights(from, to, booking.CheckInDate, booking.CheckOutDate));

            var income = propertyBookings.Sum(booking => booking.TotalPrice);

            var propertyOccupancyRate = periodDays == 0
                ? 0
                : Math.Round((decimal)occupiedNights / periodDays * 100, 2);

            return new PropertyDashboardMetric(
                property.Id,
                property.Title,
                property.City,
                property.PricePerNight,
                propertyBookings.Count,
                occupiedNights,
                income,
                propertyOccupancyRate);
        }).ToList();

        return Ok(new OwnerDashboardResponse(
            ownerId,
            from,
            to,
            properties.Count,
            bookings.Count,
            totalOccupiedNights,
            totalIncome,
            occupancyRate,
            averageIncomePerOccupiedNight,
            propertyMetrics));
    }

    [HttpGet("owner/{ownerId:guid}/bookings-export")]
    public async Task<IActionResult> ExportBookings(
        Guid ownerId,
        [FromQuery] DateOnly from,
        [FromQuery] DateOnly to,
        [FromQuery] Guid? propertyId)
    {
        if (to <= from)
        {
            return BadRequest("The 'to' date must be after the 'from' date.");
        }

        var propertiesQuery = dbContext.Properties
            .AsNoTracking()
            .Where(property => property.OwnerId == ownerId);

        if (propertyId.HasValue)
        {
            propertiesQuery = propertiesQuery.Where(property => property.Id == propertyId.Value);
        }

        var properties = await propertiesQuery.ToListAsync();

        if (properties.Count == 0)
        {
            return NotFound("No properties found for this owner and filter.");
        }

        var propertyIds = properties.Select(property => property.Id).ToList();

        var rows = await dbContext.Bookings
            .AsNoTracking()
            .Where(booking =>
                propertyIds.Contains(booking.PropertyId) &&
                booking.Status == BookingStatus.Confirmed &&
                booking.CheckInDate < to &&
                from < booking.CheckOutDate)
            .Join(
                dbContext.Properties.AsNoTracking(),
                booking => booking.PropertyId,
                property => property.Id,
                (booking, property) => new { booking, property })
            .Join(
                dbContext.Users.AsNoTracking(),
                item => item.booking.GuestId,
                user => user.Id,
                (item, user) => new { item.booking, item.property, user })
            .OrderBy(row => row.booking.CheckInDate)
            .Select(row => new BookingExportRow(
                row.booking.Id,
                row.property.Title,
                row.property.City,
                row.user.FullName,
                row.user.Email,
                row.booking.CheckInDate,
                row.booking.CheckOutDate,
                row.booking.CheckInTime,
                row.booking.CheckOutTime,
                row.booking.TotalPrice))
            .ToListAsync();

        using var workbook = new XLWorkbook();
        var worksheet = workbook.Worksheets.Add("Bookings");

        worksheet.Cell(1, 1).Value = "Booking Id";
        worksheet.Cell(1, 2).Value = "Property";
        worksheet.Cell(1, 3).Value = "City";
        worksheet.Cell(1, 4).Value = "Guest";
        worksheet.Cell(1, 5).Value = "Guest Email";
        worksheet.Cell(1, 6).Value = "Check-in Date";
        worksheet.Cell(1, 7).Value = "Check-out Date";
        worksheet.Cell(1, 8).Value = "Check-in Time";
        worksheet.Cell(1, 9).Value = "Check-out Time";
        worksheet.Cell(1, 10).Value = "Total Paid";

        var header = worksheet.Range(1, 1, 1, 10);
        header.Style.Font.Bold = true;
        header.Style.Fill.BackgroundColor = XLColor.LightGray;

        for (var i = 0; i < rows.Count; i++)
        {
            var row = rows[i];
            var excelRow = i + 2;

            worksheet.Cell(excelRow, 1).Value = row.BookingId.ToString();
            worksheet.Cell(excelRow, 2).Value = row.PropertyTitle;
            worksheet.Cell(excelRow, 3).Value = row.City;
            worksheet.Cell(excelRow, 4).Value = row.GuestName;
            worksheet.Cell(excelRow, 5).Value = row.GuestEmail;
            worksheet.Cell(excelRow, 6).Value = row.CheckInDate.ToString("yyyy-MM-dd");
            worksheet.Cell(excelRow, 7).Value = row.CheckOutDate.ToString("yyyy-MM-dd");
            worksheet.Cell(excelRow, 8).Value = row.CheckInTime.ToString("HH:mm");
            worksheet.Cell(excelRow, 9).Value = row.CheckOutTime.ToString("HH:mm");
            worksheet.Cell(excelRow, 10).Value = row.TotalPaid;
        }

        worksheet.Columns().AdjustToContents();

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);

        var fileName = $"bookings-{from:yyyyMMdd}-{to:yyyyMMdd}.xlsx";

        return File(
            stream.ToArray(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            fileName);
    }

    private static int GetOverlapNights(
        DateOnly periodStart,
        DateOnly periodEnd,
        DateOnly bookingStart,
        DateOnly bookingEnd)
    {
        var start = bookingStart > periodStart ? bookingStart : periodStart;
        var end = bookingEnd < periodEnd ? bookingEnd : periodEnd;

        return Math.Max(0, end.DayNumber - start.DayNumber);
    }
}

public record OwnerDashboardResponse(
    Guid OwnerId,
    DateOnly From,
    DateOnly To,
    int TotalProperties,
    int ConfirmedBookings,
    int OccupiedNights,
    decimal TotalIncome,
    decimal OccupancyRate,
    decimal AverageIncomePerOccupiedNight,
    List<PropertyDashboardMetric> Properties);

public record PropertyDashboardMetric(
    Guid PropertyId,
    string Title,
    string City,
    decimal PricePerNight,
    int ConfirmedBookings,
    int OccupiedNights,
    decimal Income,
    decimal OccupancyRate);

public record BookingExportRow(
    Guid BookingId,
    string PropertyTitle,
    string City,
    string GuestName,
    string GuestEmail,
    DateOnly CheckInDate,
    DateOnly CheckOutDate,
    TimeOnly CheckInTime,
    TimeOnly CheckOutTime,
    decimal TotalPaid);
