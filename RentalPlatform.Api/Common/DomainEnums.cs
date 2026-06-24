namespace RentalPlatform.Api.Common;

public enum UserRole
{
    Guest = 1,
    Owner = 2,
    Admin = 3
}

public enum BookingStatus
{
    Pending = 1,
    Confirmed = 2,
    Cancelled = 3,
    Expired = 4
}

public enum KycStatus
{
    NotStarted = 1,
    Pending = 2,
    Approved = 3,
    Rejected = 4,
    ReviewRequired = 5
}

public enum NotificationType
{
    BookingConfirmed = 1,
    KycApproved = 2,
    KycRejected = 3,
    CheckInReminder = 4,
    CheckOutReminder = 5
}