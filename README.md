[README.txt](https://github.com/user-attachments/files/35926071/README.txt)
THE GRAND IMPERIAL ORCHID - Hotel Management System (C, modular version)
=========================================================================

HOW TO BUILD
  Windows (MinGW):   double-click build.bat      or:  gcc *.c -o hotel.exe
  Linux / macOS:     make                        or:  gcc *.c -o hotel
  Code::Blocks / Dev-C++ / VS Code: add ALL the .c files to the project, then build.
  Run the program from a real terminal (cmd, PowerShell, Terminal) so the password shows * while typing.

MODULES (each module = one .c file + one .h file)
  types.h       Shared constants, enums and structs (User, Room, Booking ...), default accounts.
  utils         String helpers, safe input (readInt, readLine), hidden password input, dates, hashing.
  storage       In-memory tables, CSV load/save for every table, audit log, look-up helpers.
  validation    Username / email / password rules and phone number with country code.
  auth          Default accounts, registration, login, forgot / change password, profile.
  users         User management for staff and admin, staff registration approval, guest list.
  rooms         Add / edit / delete rooms, room lists, room status board, default rooms.
  bookings      Reservations, check-in / check-out, services, billing and invoices.
  staff         Guest feedback, staff shifts, notice board.
  reports       Hotel report, revenue, statistics, audit-log views, data files, backup / restore.
  dashboards    Menus for Admin, Manager, Receptionist and Guest.
  main.c        Start-up and the main menu.

DEPENDENCY ORDER (a module may use the ones above it)
  types.h -> utils -> storage -> validation -> auth / users / rooms / bookings / staff / reports -> dashboards -> main.c

DEFAULT ACCOUNTS (change them in types.h)
  admin / Admin@123     manager / Manager@123     receptionist / Reception@123

DATA FILES (created automatically in the folder you run the program from)
  users.csv rooms.csv bookings.csv orders.csv feedback.csv shifts.csv notices.csv registrations.csv audit_log.csv
