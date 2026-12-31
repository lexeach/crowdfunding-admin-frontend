# Registration Payment Admin UI Fix

- Existing Registration Payments page and route retained.
- Payment queue loading errors are now shown on the page as well as via toast.
- Request timestamps support both Unix seconds and normal date values.
- Existing pending/approved/rejected filters, proof view, approve/reject actions and rejection comment remain in place.

For Main Admin, the page is visible automatically. For Team/support accounts, assign `RegistrationPayments` in Admin Assignment after the backend startup registers it in `file_routes`.
