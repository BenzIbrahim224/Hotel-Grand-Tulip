/*
 * THE GRAND IMPERIAL ORCHID - Hotel Management System
 * Console application in C (works on Windows, Linux, macOS)
 *
 * STORAGE: all data is saved in readable CSV files in the program's folder:
 *   users.csv, rooms.csv, bookings.csv, orders.csv, feedback.csv,
 *   shifts.csv, notices.csv, audit_log.csv
 *   Build:  gcc hotel.c -o hotel      (no extra libraries needed)
 *
 * DEFAULT ACCOUNTS (set by the developer, created automatically on first run;
 * change the DEFAULT_* values below to use your own):
 *     Admin        : admin / Admin@123
 *     Manager      : manager / Manager@123
 *     Receptionist : receptionist / Reception@123
 * Admin cannot be registered. Public registration creates Guests only.
 * The Admin can create more Manager / Receptionist accounts.
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <stdbool.h>
#include <time.h>

#ifdef _WIN32
  #include <conio.h>
  #include <io.h>
  #include <direct.h>
  #define getcwd _getcwd
#else
  #include <termios.h>
  #include <unistd.h>
#endif

#define USER_FILE     "users.csv"
#define ROOM_FILE     "rooms.csv"
#define BOOKING_FILE  "bookings.csv"
#define ORDER_FILE    "orders.csv"
#define FEEDBACK_FILE "feedback.csv"
#define SHIFT_FILE    "shifts.csv"
#define NOTICE_FILE   "notices.csv"
#define LOG_FILE      "audit_log.csv"
#define HOTEL_NAME   "THE GRAND IMPERIAL ORCHID"

/* ---- Default accounts set by the developer (edit here) ---- */
#define DEFAULT_ADMIN_USER   "admin"
#define DEFAULT_ADMIN_EMAIL  "admin@gmail.com"
#define DEFAULT_ADMIN_PHONE  "+880-01700000000"
#define DEFAULT_ADMIN_PASS   "Admin@123"

#define DEFAULT_MANAGER_USER   "manager"
#define DEFAULT_MANAGER_EMAIL  "manager@gmail.com"
#define DEFAULT_MANAGER_PHONE  "+880-01700000001"
#define DEFAULT_MANAGER_PASS   "Manager@123"

#define DEFAULT_RECEPTIONIST_USER   "receptionist"
#define DEFAULT_RECEPTIONIST_EMAIL  "reception@gmail.com"
#define DEFAULT_RECEPTIONIST_PHONE  "+880-01700000002"
#define DEFAULT_RECEPTIONIST_PASS   "Reception@123"

#define MAX_USERS    500
#define MAX_ROOMS    200
#define MAX_BOOKINGS 2000
#define MAX_ORDERS   5000
#define MAX_FEEDBACK 1000
#define MAX_SHIFTS   1000
#define MAX_NOTICES  200

#define VAT_RATE     0.15f
#define MAX_LOGIN_ATTEMPTS 3

enum { ROLE_ADMIN = 1, ROLE_MANAGER = 2, ROLE_RECEPTIONIST = 3, ROLE_GUEST = 4 };
enum { RS_AVAILABLE = 0, RS_RESERVED = 1, RS_OCCUPIED = 2, RS_MAINTENANCE = 3 };
enum { BS_RESERVED = 0, BS_CHECKEDIN = 1, BS_CHECKEDOUT = 2, BS_CANCELLED = 3 };

/* ------------------------------------------------------------------ */
/* Data structures                                                     */
/* ------------------------------------------------------------------ */
typedef struct {
    char username[50];
    char email[50];
    char phone[25];
    int  role;
    char securityQuestion[100];
    char securityAnswerHash[20];
    char passwordHash[20];
    bool active;
    int  loyaltyPoints;
    char createdDate[12];
} User;

typedef struct {
    int   number;
    char  type[20];
    float price;
    int   capacity;
    int   status;
    char  guestUsername[50];
} Room;

typedef struct {
    int   id;
    int   roomNumber;
    char  guest[50];
    int   nights;
    char  checkInDate[12];
    int   status;
    float rate;            /* room price per night at time of booking */
    float serviceCharge;
    float totalBilled;
    char  paymentMethod[20];
    char  checkOutDate[12];
    float discountApplied;
} Booking;

typedef struct {
    int   bookingId;
    char  item[40];
    int   qty;
    float unitPrice;
} Order;

typedef struct {
    char username[50];
    int  rating;
    char comment[200];
    char date[12];
} Feedback;

typedef struct {
    char staff[50];
    char date[12];
    char shift[30];
} Shift;

typedef struct {
    char author[50];
    char date[12];
    char text[200];
} Notice;

typedef struct {
    float room, services, discountPct, discount, vat, total;
} Bill;

typedef struct { const char *code; const char *country; int digits; } Country;

static const Country countries[] = {
    {"+880", "Bangladesh", 11}, {"+91", "India", 10},       {"+92", "Pakistan", 10},
    {"+1",   "USA/Canada", 10}, {"+44", "United Kingdom", 10}, {"+971", "UAE", 9},
    {"+966", "Saudi Arabia", 9},{"+60", "Malaysia", 10},    {"+65", "Singapore", 8},
    {"+61",  "Australia", 9},   {"+81", "Japan", 10},       {"+977", "Nepal", 10}
};
#define COUNTRY_COUNT ((int)(sizeof(countries) / sizeof(countries[0])))

typedef struct { const char *name; float price; } MenuItem;
static const MenuItem serviceMenu[] = {
    {"Breakfast", 8.00f},      {"Lunch", 12.00f},        {"Dinner", 15.00f},
    {"Laundry", 5.00f},        {"Spa Session", 40.00f},  {"Airport Pickup", 25.00f},
    {"Extra Bed", 20.00f},     {"Mineral Water", 1.50f}, {"Late Checkout", 30.00f}
};
#define MENU_COUNT ((int)(sizeof(serviceMenu) / sizeof(serviceMenu[0])))

static const char *shiftNames[] = {"Morning (06:00-14:00)", "Evening (14:00-22:00)", "Night (22:00-06:00)"};
static const char *roomTypes[]  = {"Single", "Double", "Deluxe", "Suite"};

/* In-memory tables (loaded from disk when needed) */
static User     users[MAX_USERS];       static int userCount;
static Room     rooms[MAX_ROOMS];       static int roomCount;
static Booking  bookings[MAX_BOOKINGS]; static int bookingCount;
static Order    orders[MAX_ORDERS];     static int orderCount;
static Feedback feedbacks[MAX_FEEDBACK];static int feedbackCount;
static Shift    shifts[MAX_SHIFTS];     static int shiftCount;
static Notice   notices[MAX_NOTICES];   static int noticeCount;

/* ------------------------------------------------------------------ */
/* CSV storage layer                                                   */
/* Every table is a plain CSV file with a header row. You can open     */
/* them in Notepad or Excel. Fields containing commas are quoted.      */
/* ------------------------------------------------------------------ */
#define CSV_MAX_FIELDS 16
#define CSV_FIELD_LEN  256
#define CSV_LINE_LEN   2048
#define CP(dst, src)   snprintf((dst), sizeof(dst), "%s", (src))

static const char *roleName(int r);
static const char *roomStatusName(int s);
static const char *bookingStatusName(int s);

static int parseRole(const char *s) {
    for (int r = 1; r <= 4; r++) if (strcmp(roleName(r), s) == 0) return r;
    return ROLE_GUEST;                       /* unknown text -> least privilege */
}
static int parseRoomStatus(const char *s) {
    for (int r = 0; r <= 3; r++) if (strcmp(roomStatusName(r), s) == 0) return r;
    return RS_AVAILABLE;
}
static int parseBookingStatus(const char *s) {
    for (int r = 0; r <= 3; r++) if (strcmp(bookingStatusName(r), s) == 0) return r;
    return BS_CANCELLED;
}

/* Splits one CSV line into fields; understands "quoted, fields" and "" escapes. */
static int csvSplit(const char *ln, char out[][CSV_FIELD_LEN]) {
    int nf = 0;
    size_t k = 0;
    bool inq = false;
    out[0][0] = '\0';
    for (const char *p = ln; *p && *p != '\n' && *p != '\r'; p++) {
        if (inq) {
            if (*p == '"') {
                if (p[1] == '"') { if (k < CSV_FIELD_LEN - 1) out[nf][k++] = '"'; p++; }
                else inq = false;
            } else if (k < CSV_FIELD_LEN - 1) out[nf][k++] = *p;
        } else if (*p == '"') {
            inq = true;
        } else if (*p == ',') {
            out[nf][k] = '\0';
            if (nf < CSV_MAX_FIELDS - 1) nf++;
            k = 0;
            out[nf][0] = '\0';
        } else if (k < CSV_FIELD_LEN - 1) {
            out[nf][k++] = *p;
        }
    }
    out[nf][k] = '\0';
    return nf + 1;
}

static void csvField(FILE *f, const char *s) {
    if (!strpbrk(s, ",\"\r\n")) { fputs(s, f); return; }
    fputc('"', f);
    for (; *s; s++) { if (*s == '"') fputc('"', f); fputc(*s, f); }
    fputc('"', f);
}
static void cs(FILE *f, const char *s)    { csvField(f, s); fputc(',', f); }
static void csEnd(FILE *f, const char *s) { csvField(f, s); fputc('\n', f); }

/* Saves go to a temporary file first, so a crash never leaves a half-written table. */
static FILE *openSave(const char *fn, char *tmp, size_t n, const char *header) {
    snprintf(tmp, n, "%s.tmp", fn);
    FILE *f = fopen(tmp, "w");
    if (!f) { printf("Error: cannot write %s\n", fn); return NULL; }
    fputs(header, f);
    return f;
}
static void closeSave(FILE *f, const char *fn, const char *tmp) {
    fclose(f);
    remove(fn);
    if (rename(tmp, fn) != 0) printf("Error: could not update %s\n", fn);
}

static FILE *openLoad(const char *fn, char *ln, size_t n) {
    FILE *f = fopen(fn, "r");
    if (!f) return NULL;
    if (!fgets(ln, (int)n, f)) { fclose(f); return NULL; }     /* skip header row */
    return f;
}
static bool nextRow(FILE *f, char *ln, size_t n, char fld[][CSV_FIELD_LEN], int need) {
    while (fgets(ln, (int)n, f)) {
        if (ln[0] == '\n' || ln[0] == '\r' || ln[0] == '\0') continue;
        if (csvSplit(ln, fld) >= need) return true;
    }
    return false;
}

static void loadUsers(void) {
    userCount = 0;
    char ln[CSV_LINE_LEN], fld[CSV_MAX_FIELDS][CSV_FIELD_LEN];
    FILE *f = openLoad(USER_FILE, ln, sizeof ln);
    if (!f) return;
    while (userCount < MAX_USERS && nextRow(f, ln, sizeof ln, fld, 10)) {
        User *u = &users[userCount++];
        memset(u, 0, sizeof *u);
        CP(u->username, fld[0]); CP(u->email, fld[1]); CP(u->phone, fld[2]);
        u->role = parseRole(fld[3]);
        CP(u->securityQuestion, fld[4]); CP(u->securityAnswerHash, fld[5]); CP(u->passwordHash, fld[6]);
        u->active = strcmp(fld[7], "Active") == 0;
        u->loyaltyPoints = atoi(fld[8]);
        CP(u->createdDate, fld[9]);
    }
    fclose(f);
}
static void saveUsers(void) {
    char tmp[64];
    FILE *f = openSave(USER_FILE, tmp, sizeof tmp,
        "username,email,phone,role,security_question,security_answer_hash,password_hash,status,loyalty_points,created_date\n");
    if (!f) return;
    for (int i = 0; i < userCount; i++) {
        User *u = &users[i];
        cs(f, u->username); cs(f, u->email); cs(f, u->phone); cs(f, roleName(u->role));
        cs(f, u->securityQuestion); cs(f, u->securityAnswerHash); cs(f, u->passwordHash);
        cs(f, u->active ? "Active" : "Disabled");
        fprintf(f, "%d,", u->loyaltyPoints);
        csEnd(f, u->createdDate);
    }
    closeSave(f, USER_FILE, tmp);
}

static void loadRooms(void) {
    roomCount = 0;
    char ln[CSV_LINE_LEN], fld[CSV_MAX_FIELDS][CSV_FIELD_LEN];
    FILE *f = openLoad(ROOM_FILE, ln, sizeof ln);
    if (!f) return;
    while (roomCount < MAX_ROOMS && nextRow(f, ln, sizeof ln, fld, 6)) {
        Room *r = &rooms[roomCount++];
        memset(r, 0, sizeof *r);
        r->number = atoi(fld[0]);
        CP(r->type, fld[1]);
        r->price = (float)atof(fld[2]);
        r->capacity = atoi(fld[3]);
        r->status = parseRoomStatus(fld[4]);
        CP(r->guestUsername, fld[5]);
    }
    fclose(f);
}
static void saveRooms(void) {
    char tmp[64];
    FILE *f = openSave(ROOM_FILE, tmp, sizeof tmp, "room_number,type,price_per_night,capacity,status,guest_username\n");
    if (!f) return;
    for (int i = 0; i < roomCount; i++) {
        Room *r = &rooms[i];
        fprintf(f, "%d,", r->number);
        cs(f, r->type);
        fprintf(f, "%.2f,%d,", r->price, r->capacity);
        cs(f, roomStatusName(r->status));
        csEnd(f, r->guestUsername);
    }
    closeSave(f, ROOM_FILE, tmp);
}

static void loadBookings(void) {
    bookingCount = 0;
    char ln[CSV_LINE_LEN], fld[CSV_MAX_FIELDS][CSV_FIELD_LEN];
    FILE *f = openLoad(BOOKING_FILE, ln, sizeof ln);
    if (!f) return;
    while (bookingCount < MAX_BOOKINGS && nextRow(f, ln, sizeof ln, fld, 12)) {
        Booking *b = &bookings[bookingCount++];
        memset(b, 0, sizeof *b);
        b->id = atoi(fld[0]);
        b->roomNumber = atoi(fld[1]);
        CP(b->guest, fld[2]);
        b->nights = atoi(fld[3]);
        CP(b->checkInDate, fld[4]);
        b->status = parseBookingStatus(fld[5]);
        b->rate = (float)atof(fld[6]);
        b->serviceCharge = (float)atof(fld[7]);
        b->totalBilled = (float)atof(fld[8]);
        CP(b->paymentMethod, fld[9]);
        CP(b->checkOutDate, fld[10]);
        b->discountApplied = (float)atof(fld[11]);
    }
    fclose(f);
}
static void saveBookings(void) {
    char tmp[64];
    FILE *f = openSave(BOOKING_FILE, tmp, sizeof tmp,
        "booking_id,room_number,guest,nights,check_in_date,status,rate,service_charge,total_billed,payment_method,check_out_date,discount_percent\n");
    if (!f) return;
    for (int i = 0; i < bookingCount; i++) {
        Booking *b = &bookings[i];
        fprintf(f, "%d,%d,", b->id, b->roomNumber);
        cs(f, b->guest);
        fprintf(f, "%d,", b->nights);
        cs(f, b->checkInDate);
        cs(f, bookingStatusName(b->status));
        fprintf(f, "%.2f,%.2f,%.2f,", b->rate, b->serviceCharge, b->totalBilled);
        cs(f, b->paymentMethod);
        cs(f, b->checkOutDate);
        fprintf(f, "%.2f\n", b->discountApplied);
    }
    closeSave(f, BOOKING_FILE, tmp);
}

static void loadOrders(void) {
    orderCount = 0;
    char ln[CSV_LINE_LEN], fld[CSV_MAX_FIELDS][CSV_FIELD_LEN];
    FILE *f = openLoad(ORDER_FILE, ln, sizeof ln);
    if (!f) return;
    while (orderCount < MAX_ORDERS && nextRow(f, ln, sizeof ln, fld, 4)) {
        Order *o = &orders[orderCount++];
        memset(o, 0, sizeof *o);
        o->bookingId = atoi(fld[0]);
        CP(o->item, fld[1]);
        o->qty = atoi(fld[2]);
        o->unitPrice = (float)atof(fld[3]);
    }
    fclose(f);
}
static void saveOrders(void) {
    char tmp[64];
    FILE *f = openSave(ORDER_FILE, tmp, sizeof tmp, "booking_id,item,quantity,unit_price\n");
    if (!f) return;
    for (int i = 0; i < orderCount; i++) {
        fprintf(f, "%d,", orders[i].bookingId);
        cs(f, orders[i].item);
        fprintf(f, "%d,%.2f\n", orders[i].qty, orders[i].unitPrice);
    }
    closeSave(f, ORDER_FILE, tmp);
}

static void loadFeedback(void) {
    feedbackCount = 0;
    char ln[CSV_LINE_LEN], fld[CSV_MAX_FIELDS][CSV_FIELD_LEN];
    FILE *f = openLoad(FEEDBACK_FILE, ln, sizeof ln);
    if (!f) return;
    while (feedbackCount < MAX_FEEDBACK && nextRow(f, ln, sizeof ln, fld, 4)) {
        Feedback *fb = &feedbacks[feedbackCount++];
        memset(fb, 0, sizeof *fb);
        CP(fb->username, fld[0]);
        fb->rating = atoi(fld[1]);
        CP(fb->comment, fld[2]);
        CP(fb->date, fld[3]);
    }
    fclose(f);
}
static void saveFeedback(void) {
    char tmp[64];
    FILE *f = openSave(FEEDBACK_FILE, tmp, sizeof tmp, "username,rating,comment,feedback_date\n");
    if (!f) return;
    for (int i = 0; i < feedbackCount; i++) {
        cs(f, feedbacks[i].username);
        fprintf(f, "%d,", feedbacks[i].rating);
        cs(f, feedbacks[i].comment);
        csEnd(f, feedbacks[i].date);
    }
    closeSave(f, FEEDBACK_FILE, tmp);
}

static void loadShifts(void) {
    shiftCount = 0;
    char ln[CSV_LINE_LEN], fld[CSV_MAX_FIELDS][CSV_FIELD_LEN];
    FILE *f = openLoad(SHIFT_FILE, ln, sizeof ln);
    if (!f) return;
    while (shiftCount < MAX_SHIFTS && nextRow(f, ln, sizeof ln, fld, 3)) {
        Shift *s = &shifts[shiftCount++];
        memset(s, 0, sizeof *s);
        CP(s->staff, fld[0]); CP(s->date, fld[1]); CP(s->shift, fld[2]);
    }
    fclose(f);
}
static void saveShifts(void) {
    char tmp[64];
    FILE *f = openSave(SHIFT_FILE, tmp, sizeof tmp, "staff,shift_date,shift_name\n");
    if (!f) return;
    for (int i = 0; i < shiftCount; i++) { cs(f, shifts[i].staff); cs(f, shifts[i].date); csEnd(f, shifts[i].shift); }
    closeSave(f, SHIFT_FILE, tmp);
}

static void loadNotices(void) {
    noticeCount = 0;
    char ln[CSV_LINE_LEN], fld[CSV_MAX_FIELDS][CSV_FIELD_LEN];
    FILE *f = openLoad(NOTICE_FILE, ln, sizeof ln);
    if (!f) return;
    while (noticeCount < MAX_NOTICES && nextRow(f, ln, sizeof ln, fld, 3)) {
        Notice *n = &notices[noticeCount++];
        memset(n, 0, sizeof *n);
        CP(n->author, fld[0]); CP(n->date, fld[1]); CP(n->text, fld[2]);
    }
    fclose(f);
}
static void saveNotices(void) {
    char tmp[64];
    FILE *f = openSave(NOTICE_FILE, tmp, sizeof tmp, "author,notice_date,message\n");
    if (!f) return;
    for (int i = 0; i < noticeCount; i++) { cs(f, notices[i].author); cs(f, notices[i].date); csEnd(f, notices[i].text); }
    closeSave(f, NOTICE_FILE, tmp);
}

static int countRecords(const char *fn) {          /* data rows, -1 if file missing */
    FILE *f = fopen(fn, "r");
    if (!f) return -1;
    char ln[CSV_LINE_LEN];
    int n = 0;
    while (fgets(ln, sizeof ln, f)) if (ln[0] != '\n' && ln[0] != '\r') n++;
    fclose(f);
    return n > 0 ? n - 1 : 0;
}

/* ------------------------------------------------------------------ */
/* Input / string utilities                                            */
/* ------------------------------------------------------------------ */
static void trim(char *s) {
    size_t n = strlen(s), start = 0;
    while (n > 0 && isspace((unsigned char)s[n - 1])) s[--n] = '\0';
    while (s[start] && isspace((unsigned char)s[start])) start++;
    if (start) memmove(s, s + start, strlen(s + start) + 1);
}

static void toLowerStr(char *s) {
    for (; *s; s++) *s = (char)tolower((unsigned char)*s);
}

static void readLine(const char *prompt, char *buf, size_t size) {
    printf("%s", prompt);
    fflush(stdout);
    if (!fgets(buf, (int)size, stdin)) {
        printf("\nInput closed. Exiting.\n");
        exit(0);
    }
    size_t n = strlen(buf);
    if (n > 0 && buf[n - 1] == '\n') buf[n - 1] = '\0';
    else { int c; while ((c = getchar()) != '\n' && c != EOF); }
}

static int readInt(const char *prompt, int min, int max) {
    char buf[64];
    for (;;) {
        readLine(prompt, buf, sizeof buf);
        trim(buf);
        char *end;
        long v = strtol(buf, &end, 10);
        if (buf[0] != '\0' && *end == '\0' && v >= min && v <= max) return (int)v;
        printf("  Please enter a number between %d and %d.\n", min, max);
    }
}

static float readFloat(const char *prompt, float min, float max) {
    char buf[64];
    for (;;) {
        readLine(prompt, buf, sizeof buf);
        trim(buf);
        char *end;
        double v = strtod(buf, &end);
        if (buf[0] != '\0' && *end == '\0' && v >= min && v <= max) return (float)v;
        printf("  Please enter a value between %.2f and %.2f.\n", min, max);
    }
}

static bool confirm(const char *prompt) {
    char buf[16];
    readLine(prompt, buf, sizeof buf);
    trim(buf);
    return buf[0] == 'y' || buf[0] == 'Y';
}

/* Hidden password input: shows * for every character typed */
static void readPassword(const char *prompt, char *out, size_t size) {
    static bool warned = false;
#ifdef _WIN32
    bool tty = _isatty(_fileno(stdin)) != 0;
#else
    bool tty = isatty(STDIN_FILENO) != 0;
#endif
    if (!tty) {
        if (!warned) {
            printf("\n[!] This console cannot hide typing (input is redirected, or you are in an IDE output window).\n"
                   "    Run the program from a real terminal (cmd, PowerShell, Terminal) to see * while typing.\n");
            warned = true;
        }
        printf("%s", prompt);
        fflush(stdout);
        if (!fgets(out, (int)size, stdin)) { out[0] = '\0'; exit(0); }
        out[strcspn(out, "\n")] = '\0';
        return;
    }
    printf("%s", prompt);
    fflush(stdout);
    size_t i = 0;
#ifdef _WIN32
    int ch;
    while ((ch = _getch()) != '\r' && ch != '\n') {
        if (ch == 0 || ch == 224) { _getch(); continue; }      /* ignore arrow/function keys */
        if (ch == 8 || ch == 127) {
            if (i > 0) { i--; printf("\b \b"); fflush(stdout); }
        } else if (ch == 3) {
            exit(0);
        } else if (ch >= 32 && i < size - 1) {
            out[i++] = (char)ch;
            printf("*");
            fflush(stdout);
        }
    }
    out[i] = '\0';
    printf("\n");
#else
    struct termios oldt, newt;
    tcgetattr(STDIN_FILENO, &oldt);
    newt = oldt;
    newt.c_lflag &= (tcflag_t)~(ECHO | ICANON);
    tcsetattr(STDIN_FILENO, TCSANOW, &newt);
    int ch;
    while ((ch = getchar()) != '\n' && ch != '\r' && ch != EOF) {
        if (ch == 127 || ch == 8) {
            if (i > 0) { i--; printf("\b \b"); fflush(stdout); }
        } else if (ch >= 32 && i < size - 1) {
            out[i++] = (char)ch;
            printf("*");
            fflush(stdout);
        }
    }
    out[i] = '\0';
    tcsetattr(STDIN_FILENO, TCSANOW, &oldt);
    printf("\n");
#endif
}

static void today(char *out) {          /* out must hold 12 bytes */
    time_t t = time(NULL);
    strftime(out, 12, "%Y-%m-%d", localtime(&t));
}

static bool isValidDate(const char *d) {
    if (strlen(d) != 10 || d[4] != '-' || d[7] != '-') return false;
    for (int i = 0; i < 10; i++)
        if (i != 4 && i != 7 && !isdigit((unsigned char)d[i])) return false;
    int y, m, day;
    if (sscanf(d, "%4d-%2d-%2d", &y, &m, &day) != 3) return false;
    if (m < 1 || m > 12 || day < 1) return false;
    int dim[] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
    if ((y % 4 == 0 && y % 100 != 0) || y % 400 == 0) dim[1] = 29;
    return day <= dim[m - 1];
}

static void addDays(const char *date, int n, char *out) {
    struct tm tmv;
    memset(&tmv, 0, sizeof tmv);
    sscanf(date, "%4d-%2d-%2d", &tmv.tm_year, &tmv.tm_mon, &tmv.tm_mday);
    tmv.tm_year -= 1900;
    tmv.tm_mon  -= 1;
    tmv.tm_hour = 12;
    tmv.tm_mday += n;
    mktime(&tmv);
    strftime(out, 12, "%Y-%m-%d", &tmv);
}

static void hashText(const char *s, char *out) {   /* out >= 20 bytes */
    unsigned long long h = 1469598103934665603ULL;
    const char *salt = "GIO$2026";
    for (const char *p = salt; *p; p++) { h ^= (unsigned char)*p; h *= 1099511628211ULL; }
    for (const char *p = s; *p; p++)    { h ^= (unsigned char)*p; h *= 1099511628211ULL; }
    snprintf(out, 20, "%016llx", h);
}

static void logAction(const char *username, const char *action) {
    FILE *t = fopen(LOG_FILE, "rb");
    bool isNew = true;
    if (t) { fseek(t, 0, SEEK_END); isNew = ftell(t) <= 0; fclose(t); }
    FILE *f = fopen(LOG_FILE, "a");
    if (!f) return;
    if (isNew) fputs("logged_at,username,action\n", f);
    time_t now = time(NULL);
    char ts[32];
    strftime(ts, sizeof ts, "%Y-%m-%d %H:%M:%S", localtime(&now));
    cs(f, ts);
    cs(f, username);
    csEnd(f, action);
    fclose(f);
}

static const char *roleName(int r) {
    switch (r) {
        case ROLE_ADMIN: return "Admin";
        case ROLE_MANAGER: return "Manager";
        case ROLE_RECEPTIONIST: return "Receptionist";
        case ROLE_GUEST: return "Guest";
    }
    return "Unknown";
}
static const char *roomStatusName(int s) {
    switch (s) {
        case RS_AVAILABLE: return "Available";
        case RS_RESERVED: return "Reserved";
        case RS_OCCUPIED: return "Occupied";
        case RS_MAINTENANCE: return "Maintenance";
    }
    return "?";
}
static const char *bookingStatusName(int s) {
    switch (s) {
        case BS_RESERVED: return "Reserved";
        case BS_CHECKEDIN: return "Checked-In";
        case BS_CHECKEDOUT: return "Checked-Out";
        case BS_CANCELLED: return "Cancelled";
    }
    return "?";
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */
static bool endsWithNoCase(const char *s, const char *suffix) {
    size_t ls = strlen(s), lx = strlen(suffix);
    if (ls < lx) return false;
    for (size_t i = 0; i < lx; i++)
        if (tolower((unsigned char)s[ls - lx + i]) != tolower((unsigned char)suffix[i])) return false;
    return true;
}

static bool isValidEmail(const char *email) {
    const char *at = strchr(email, '@');
    if (!at || at == email || strchr(at + 1, '@')) return false;
    if (strchr(email, ' ') || strlen(email) >= 50) return false;
    return endsWithNoCase(email, "@gmail.com") || endsWithNoCase(email, "@diu.edu.bd");
}

static bool isValidUsername(const char *u) {
    size_t n = strlen(u);
    if (n < 3 || n > 20) return false;
    for (size_t i = 0; i < n; i++)
        if (!isalnum((unsigned char)u[i]) && u[i] != '_') return false;
    return true;
}

static bool isValidPassword(const char *pwd) {
    if (strlen(pwd) < 6) return false;
    bool up = false, lo = false, sp = false;
    for (int i = 0; pwd[i]; i++) {
        if (isupper((unsigned char)pwd[i])) up = true;
        else if (islower((unsigned char)pwd[i])) lo = true;
        else if (!isalnum((unsigned char)pwd[i])) sp = true;
    }
    return up && lo && sp;
}

static void inputPhone(char *out, size_t size) {
    char code[24], num[32];
    for (;;) {
        char raw[16];
        readLine("Country code (press Enter for +880 Bangladesh): ", raw, sizeof raw);
        trim(raw);
        if (raw[0] == '\0') strcpy(raw, "+880");
        if (raw[0] == '+') snprintf(code, sizeof code, "%s", raw);
        else snprintf(code, sizeof code, "+%s", raw);
        size_t L = strlen(code);
        bool ok = (L >= 2 && L <= 4);
        for (size_t i = 1; ok && i < L; i++) if (!isdigit((unsigned char)code[i])) ok = false;
        if (ok) break;
        printf("  Invalid country code. Examples: +880, +91, +1, +44\n");
    }
    const Country *c = NULL;
    for (int i = 0; i < COUNTRY_COUNT; i++)
        if (strcmp(countries[i].code, code) == 0) { c = &countries[i]; break; }
    if (c) printf("  %s selected (%s)\n", c->code, c->country);

    for (;;) {
        if (c && strcmp(c->code, "+880") == 0)
            printf("  Bangladesh numbers are 11 digits, e.g. 01712345678\n");
        else if (c)
            printf("  Number must be exactly %d digits (no country code, no spaces).\n", c->digits);
        else
            printf("  Unlisted country code: enter 7 to 12 digits.\n");
        readLine("Phone number: ", num, sizeof num);
        trim(num);
        size_t L = strlen(num);
        bool ok = L > 0;
        for (size_t i = 0; ok && i < L; i++) if (!isdigit((unsigned char)num[i])) ok = false;
        if (!ok) { printf("  Digits only, please.\n"); continue; }
        if (c) {
            if ((int)L != c->digits) { printf("  Wrong length: need %d digits.\n", c->digits); continue; }
            if (strcmp(c->code, "+880") == 0 && !(num[0] == '0' && num[1] == '1' && num[2] >= '3' && num[2] <= '9')) {
                printf("  Bangladesh mobile numbers start with 013-019.\n");
                continue;
            }
        } else if (L < 7 || L > 12) {
            printf("  Number must be 7 to 12 digits.\n");
            continue;
        }
        break;
    }
    snprintf(out, size, "%s-%s", code, num);
}

/* ------------------------------------------------------------------ */
/* Lookups                                                             */
/* ------------------------------------------------------------------ */
static int findUser(const char *name) {
    for (int i = 0; i < userCount; i++)
        if (strcmp(users[i].username, name) == 0) return i;
    return -1;
}
static int findRoom(int number) {
    for (int i = 0; i < roomCount; i++)
        if (rooms[i].number == number) return i;
    return -1;
}
static int findBooking(int id) {
    for (int i = 0; i < bookingCount; i++)
        if (bookings[i].id == id) return i;
    return -1;
}
static int nextBookingId(void) {
    int m = 1000;
    for (int i = 0; i < bookingCount; i++) if (bookings[i].id > m) m = bookings[i].id;
    return m + 1;
}

/* ------------------------------------------------------------------ */
/* Display helpers                                                     */
/* ------------------------------------------------------------------ */
static void line(void) { printf("--------------------------------------------------------------------------\n"); }

static void showRooms(int mode, const char *typeFilter, bool staff) {
    loadRooms();
    bool found = false;
    printf("\n%-8s %-10s %-5s %-10s %-12s", "Room", "Type", "Beds", "Price/Nt", "Status");
    if (staff) printf(" %-15s", "Guest");
    printf("\n");
    line();
    for (int i = 0; i < roomCount; i++) {
        Room *r = &rooms[i];
        if (mode == 1 && r->status != RS_AVAILABLE) continue;
        if (typeFilter && strcmp(r->type, typeFilter) != 0) continue;
        printf("%-8d %-10s %-5d $%-9.2f %-12s", r->number, r->type, r->capacity, r->price, roomStatusName(r->status));
        if (staff) printf(" %-15s", r->status == RS_AVAILABLE || r->status == RS_MAINTENANCE ? "-" : r->guestUsername);
        printf("\n");
        found = true;
    }
    if (!found) printf("No rooms found.\n");
}

static void printBookingRow(const Booking *b) {
    printf("%-6d %-6d %-15s %-11s %-6d %-12s $%-8.2f\n", b->id, b->roomNumber, b->guest,
           b->checkInDate, b->nights, bookingStatusName(b->status), b->serviceCharge);
}
static void printBookingHeader(void) {
    printf("\n%-6s %-6s %-15s %-11s %-6s %-12s %-9s\n", "ID", "Room", "Guest", "Date", "Nights", "Status", "Services");
    line();
}

static void showBookings(int statusFilter, const char *guestFilter) {   /* -1 = any, NULL = any */
    loadBookings();
    bool found = false;
    printBookingHeader();
    for (int i = 0; i < bookingCount; i++) {
        Booking *b = &bookings[i];
        if (statusFilter >= 0 && b->status != statusFilter) continue;
        if (guestFilter && strcmp(b->guest, guestFilter) != 0) continue;
        printBookingRow(b);
        found = true;
    }
    if (!found) printf("No bookings found.\n");
}

static void showServiceMenu(void) {
    printf("\n--- ROOM SERVICE & EXTRAS ---\n");
    for (int i = 0; i < MENU_COUNT; i++)
        printf("%2d. %-16s $%.2f\n", i + 1, serviceMenu[i].name, serviceMenu[i].price);
}

/* ------------------------------------------------------------------ */
/* Billing                                                             */
/* ------------------------------------------------------------------ */
static float discountForPoints(int pts) {
    if (pts >= 500) return 10.0f;     /* Gold */
    if (pts >= 200) return 5.0f;      /* Silver */
    return 0.0f;
}
static const char *tierName(int pts) {
    if (pts >= 500) return "Gold (10% off room charge)";
    if (pts >= 200) return "Silver (5% off room charge)";
    return "Standard (earn 200 points for Silver)";
}

static Bill computeBill(const Booking *b, float discountPct) {
    Bill r;
    r.room = b->rate * (float)b->nights;
    r.services = b->serviceCharge;
    r.discountPct = discountPct;
    r.discount = r.room * discountPct / 100.0f;
    r.vat = (r.room - r.discount + r.services) * VAT_RATE;
    r.total = r.room - r.discount + r.services + r.vat;
    return r;
}

static void printInvoice(const Booking *b, const Bill *bill, bool isFinal) {
    printf("\n==========================================\n");
    printf("   %s\n", HOTEL_NAME);
    printf("   %s\n", isFinal ? "FINAL INVOICE" : "CURRENT BILL (ESTIMATE)");
    printf("==========================================\n");
    printf("Booking ID : %d\nGuest      : %s\nRoom       : %d\n", b->id, b->guest, b->roomNumber);
    printf("Check-in   : %s\nNights     : %d\n", b->checkInDate, b->nights);
    printf("------------------------------------------\n");
    printf("Room (%d x $%.2f)%*s $%9.2f\n", b->nights, b->rate, 12, "", bill->room);
    loadOrders();
    for (int i = 0; i < orderCount; i++) {
        if (orders[i].bookingId != b->id) continue;
        printf("  %-16s x%-3d @ $%-6.2f $%9.2f\n", orders[i].item, orders[i].qty,
               orders[i].unitPrice, orders[i].qty * orders[i].unitPrice);
    }
    if (bill->discount > 0) printf("Loyalty discount (%.0f%%)%*s-$%8.2f\n", bill->discountPct, 7, "", bill->discount);
    printf("VAT (%.0f%%)%*s $%9.2f\n", VAT_RATE * 100, 22, "", bill->vat);
    printf("------------------------------------------\n");
    printf("TOTAL%*s $%9.2f\n", 27, "", bill->total);
    printf("==========================================\n");
}

/* ------------------------------------------------------------------ */
/* Accounts                                                            */
/* ------------------------------------------------------------------ */
static bool isReservedUsername(const char *lowName) {
    return strcmp(lowName, DEFAULT_ADMIN_USER) == 0 || strcmp(lowName, DEFAULT_MANAGER_USER) == 0 ||
           strcmp(lowName, DEFAULT_RECEPTIONIST_USER) == 0;
}

static void seedAccount(const char *user, const char *email, const char *phone, int role, const char *pass) {
    if (userCount >= MAX_USERS) return;
    User a;
    memset(&a, 0, sizeof a);
    snprintf(a.username, sizeof a.username, "%s", user);
    snprintf(a.email, sizeof a.email, "%s", email);
    snprintf(a.phone, sizeof a.phone, "%s", phone);
    a.role = role;
    strcpy(a.securityQuestion, "Name of the hotel's flower?");
    hashText("orchid", a.securityAnswerHash);
    hashText(pass, a.passwordHash);
    a.active = true;
    today(a.createdDate);
    users[userCount++] = a;
    printf("  %-13s -> username: %-13s | password: %s\n", roleName(role), user, pass);
}

static void ensureDefaults(void) {
    loadUsers();
    bool firstRun = (userCount == 0);
    bool hasAdmin = false;
    for (int i = 0; i < userCount; i++) if (users[i].role == ROLE_ADMIN) hasAdmin = true;
    if (firstRun || !hasAdmin) {
        printf("\n[First run] Default accounts created (set by the developer):\n");
        if (!hasAdmin)
            seedAccount(DEFAULT_ADMIN_USER, DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_PHONE, ROLE_ADMIN, DEFAULT_ADMIN_PASS);
        if (firstRun) {
            seedAccount(DEFAULT_MANAGER_USER, DEFAULT_MANAGER_EMAIL, DEFAULT_MANAGER_PHONE, ROLE_MANAGER, DEFAULT_MANAGER_PASS);
            seedAccount(DEFAULT_RECEPTIONIST_USER, DEFAULT_RECEPTIONIST_EMAIL, DEFAULT_RECEPTIONIST_PHONE,
                        ROLE_RECEPTIONIST, DEFAULT_RECEPTIONIST_PASS);
        }
        saveUsers();
        printf("  Please change these passwords after logging in.\n");
        logAction("system", "Default accounts created");
    }

    loadRooms();
    if (roomCount == 0) {
        struct { int n; const char *t; float p; int c; } seed[] = {
            {101, "Single", 60, 1}, {102, "Single", 60, 1}, {103, "Double", 90, 2}, {104, "Double", 90, 2},
            {201, "Deluxe", 130, 2}, {202, "Deluxe", 130, 3}, {203, "Double", 95, 2},
            {301, "Suite", 220, 4}, {302, "Suite", 250, 4}
        };
        for (int i = 0; i < 9; i++) {
            Room r;
            memset(&r, 0, sizeof r);
            r.number = seed[i].n; snprintf(r.type, sizeof r.type, "%s", seed[i].t);
            r.price = seed[i].p; r.capacity = seed[i].c; r.status = RS_AVAILABLE;
            strcpy(r.guestUsername, "NONE");
            rooms[roomCount++] = r;
        }
        saveRooms();
    }
}

static void getNewPassword(char *out) {
    char p1[50], p2[50];
    for (;;) {
        readPassword("New Password (min 6, 1 upper, 1 lower, 1 special): ", p1, sizeof p1);
        if (!isValidPassword(p1)) { printf("  Password does not meet complexity requirements.\n"); continue; }
        readPassword("Confirm Password: ", p2, sizeof p2);
        if (strcmp(p1, p2) != 0) { printf("  Passwords do not match.\n"); continue; }
        break;
    }
    strcpy(out, p1);
}

/* Creates an account with a role fixed by the caller (never chosen by the user). */
static bool createAccount(int role) {
    loadUsers();
    if (userCount >= MAX_USERS) { printf("User database is full.\n"); return false; }
    User u;
    memset(&u, 0, sizeof u);
    char buf[100];

    for (;;) {
        readLine("Username (3-20 letters/digits/_): ", buf, sizeof buf);
        trim(buf);
        if (!isValidUsername(buf)) { printf("  Invalid username.\n"); continue; }
        char low[100]; snprintf(low, sizeof low, "%s", buf); toLowerStr(low);
        if (isReservedUsername(low)) { printf("  That username is reserved.\n"); continue; }
        if (findUser(buf) >= 0) { printf("  Username already taken.\n"); continue; }
        break;
    }
    snprintf(u.username, sizeof u.username, "%s", buf);

    for (;;) {
        readLine("Email (@gmail.com or @diu.edu.bd): ", buf, sizeof buf);
        trim(buf);
        if (!isValidEmail(buf)) { printf("  Invalid email. Must end in @gmail.com or @diu.edu.bd\n"); continue; }
        bool dup = false;
        char a[100], b2[100];
        snprintf(a, sizeof a, "%s", buf);
        toLowerStr(a);
        for (int i = 0; i < userCount; i++) {
            snprintf(b2, sizeof b2, "%s", users[i].email);
            toLowerStr(b2);
            if (strcmp(a, b2) == 0) { dup = true; break; }
        }
        if (dup) { printf("  That email is already registered.\n"); continue; }
        break;
    }
    snprintf(u.email, sizeof u.email, "%s", buf);

    inputPhone(u.phone, sizeof u.phone);

    for (;;) {
        readLine("Security Question (e.g. Your first pet's name?): ", buf, sizeof buf);
        trim(buf);
        if (strlen(buf) >= 5) break;
        printf("  Question is too short.\n");
    }
    snprintf(u.securityQuestion, sizeof u.securityQuestion, "%s", buf);

    for (;;) {
        readLine("Security Answer: ", buf, sizeof buf);
        trim(buf);
        if (buf[0]) break;
        printf("  Answer cannot be empty.\n");
    }
    toLowerStr(buf);
    hashText(buf, u.securityAnswerHash);

    char pw[50];
    getNewPassword(pw);
    hashText(pw, u.passwordHash);

    u.role = role;
    u.active = true;
    u.loyaltyPoints = 0;
    today(u.createdDate);

    users[userCount++] = u;
    saveUsers();
    return true;
}

static void changePassword(const char *uname) {
    loadUsers();
    int i = findUser(uname);
    if (i < 0) return;
    char cur[50], h[20], np[50];
    readPassword("Current Password: ", cur, sizeof cur);
    hashText(cur, h);
    if (strcmp(h, users[i].passwordHash) != 0) { printf("Incorrect current password.\n"); return; }
    getNewPassword(np);
    hashText(np, users[i].passwordHash);
    saveUsers();
    printf("Password changed successfully.\n");
    logAction(uname, "Changed own password");
}

static void viewProfile(const char *uname) {
    loadUsers();
    int i = findUser(uname);
    if (i < 0) return;
    User *u = &users[i];
    printf("\n--- MY PROFILE ---\n");
    printf("Username     : %s\nRole         : %s\nEmail        : %s\nPhone        : %s\n", u->username, roleName(u->role), u->email, u->phone);
    printf("Member since : %s\n", u->createdDate);
    if (u->role == ROLE_GUEST) printf("Loyalty      : %d points - %s\n", u->loyaltyPoints, tierName(u->loyaltyPoints));
}

static void editProfile(const char *uname) {
    loadUsers();
    int i = findUser(uname);
    if (i < 0) return;
    printf("\n1. Change Email\n2. Change Phone\n0. Back\n");
    int c = readInt("Choice: ", 0, 2);
    if (c == 1) {
        char buf[100];
        readLine("New Email (@gmail.com or @diu.edu.bd): ", buf, sizeof buf);
        trim(buf);
        if (!isValidEmail(buf)) { printf("Invalid email.\n"); return; }
        char a[100], b2[100];
        snprintf(a, sizeof a, "%s", buf); toLowerStr(a);
        for (int k = 0; k < userCount; k++) {
            snprintf(b2, sizeof b2, "%s", users[k].email); toLowerStr(b2);
            if (k != i && strcmp(a, b2) == 0) { printf("That email is already registered.\n"); return; }
        }
        snprintf(users[i].email, sizeof users[i].email, "%s", buf);
        saveUsers();
        printf("Email updated.\n");
        logAction(uname, "Updated email");
    } else if (c == 2) {
        inputPhone(users[i].phone, sizeof users[i].phone);
        saveUsers();
        printf("Phone updated.\n");
        logAction(uname, "Updated phone");
    }
}

static void registerUser(void) {
    printf("\n--- GUEST REGISTRATION ---\n");
    printf("(Staff accounts are created by the Administrator.)\n");
    char name[50] = "";
    if (createAccount(ROLE_GUEST)) {
        loadUsers();
        if (userCount > 0) snprintf(name, sizeof name, "%s", users[userCount - 1].username);
        printf("\nRegistration successful! You can now log in.\n");
        logAction(name, "Registered new guest account");
    }
}

static void resetPassword(void) {
    char name[50], ans[100], h[20];
    printf("\n--- FORGOT PASSWORD ---\n");
    readLine("Enter Username: ", name, sizeof name);
    trim(name);
    loadUsers();
    int i = findUser(name);
    if (i < 0) { printf("User not found.\n"); return; }
    printf("Security Question: %s\n", users[i].securityQuestion);
    readLine("Answer: ", ans, sizeof ans);
    trim(ans); toLowerStr(ans);
    hashText(ans, h);
    if (strcmp(h, users[i].securityAnswerHash) != 0) {
        printf("Incorrect security answer.\n");
        logAction(name, "Failed password reset attempt");
        return;
    }
    char np[50];
    getNewPassword(np);
    hashText(np, users[i].passwordHash);
    saveUsers();
    printf("Password updated successfully!\n");
    logAction(name, "Reset password via security question");
}

/* ------------------------------------------------------------------ */
/* Room management                                                     */
/* ------------------------------------------------------------------ */
static bool selectRoomType(char *out, size_t size) {
    printf("Room types:\n");
    for (int i = 0; i < 4; i++) printf("  %d. %s\n", i + 1, roomTypes[i]);
    int c = readInt("Choose type (0 to cancel): ", 0, 4);
    if (c == 0) return false;
    snprintf(out, size, "%s", roomTypes[c - 1]);
    return true;
}

static void addRoom(const char *actor) {
    loadRooms();
    if (roomCount >= MAX_ROOMS) { printf("Room database is full.\n"); return; }
    printf("\n--- ADD NEW ROOM ---\n");
    int n = readInt("Room Number (e.g. 105): ", 1, 9999);
    if (findRoom(n) >= 0) { printf("Room %d already exists.\n", n); return; }
    Room r;
    memset(&r, 0, sizeof r);
    r.number = n;
    if (!selectRoomType(r.type, sizeof r.type)) return;
    r.price = readFloat("Price per night ($): ", 1.0f, 100000.0f);
    r.capacity = readInt("Capacity (persons 1-6): ", 1, 6);
    r.status = RS_AVAILABLE;
    strcpy(r.guestUsername, "NONE");
    rooms[roomCount++] = r;
    saveRooms();
    printf("Room %d added successfully.\n", n);
    char msg[100]; snprintf(msg, sizeof msg, "Added room %d (%s)", n, r.type);
    logAction(actor, msg);
}

static void editRoom(const char *actor, bool priceOnly) {
    showRooms(0, NULL, true);
    int n = readInt("Room number to edit (0 to cancel): ", 0, 9999);
    if (!n) return;
    int i = findRoom(n);
    if (i < 0) { printf("Room not found.\n"); return; }
    int c = 1;
    if (!priceOnly) {
        printf("1. Change Price\n2. Change Type\n3. Change Capacity\n0. Back\n");
        c = readInt("Choice: ", 0, 3);
    }
    char msg[100];
    if (c == 1) {
        rooms[i].price = readFloat("New price per night ($): ", 1.0f, 100000.0f);
        snprintf(msg, sizeof msg, "Changed price of room %d to $%.2f", n, rooms[i].price);
    } else if (c == 2) {
        if (!selectRoomType(rooms[i].type, sizeof rooms[i].type)) return;
        snprintf(msg, sizeof msg, "Changed type of room %d to %s", n, rooms[i].type);
    } else if (c == 3) {
        rooms[i].capacity = readInt("New capacity (1-6): ", 1, 6);
        snprintf(msg, sizeof msg, "Changed capacity of room %d", n);
    } else return;
    saveRooms();
    printf("Room updated.\n");
    logAction(actor, msg);
}

static void deleteRoom(const char *actor) {
    showRooms(0, NULL, true);
    int n = readInt("Room number to delete (0 to cancel): ", 0, 9999);
    if (!n) return;
    int i = findRoom(n);
    if (i < 0) { printf("Room not found.\n"); return; }
    if (rooms[i].status == RS_RESERVED || rooms[i].status == RS_OCCUPIED) {
        printf("Cannot delete a reserved or occupied room.\n");
        return;
    }
    if (!confirm("Delete this room permanently? (y/n): ")) return;
    for (int k = i; k < roomCount - 1; k++) rooms[k] = rooms[k + 1];
    roomCount--;
    saveRooms();
    printf("Room %d deleted.\n", n);
    char msg[60]; snprintf(msg, sizeof msg, "Deleted room %d", n);
    logAction(actor, msg);
}

static void setRoomMaintenance(const char *actor) {
    showRooms(0, NULL, true);
    int n = readInt("Room number (0 to cancel): ", 0, 9999);
    if (!n) return;
    int i = findRoom(n);
    if (i < 0) { printf("Room not found.\n"); return; }
    char msg[80];
    if (rooms[i].status == RS_AVAILABLE) {
        rooms[i].status = RS_MAINTENANCE;
        snprintf(msg, sizeof msg, "Room %d set to Maintenance", n);
    } else if (rooms[i].status == RS_MAINTENANCE) {
        rooms[i].status = RS_AVAILABLE;
        snprintf(msg, sizeof msg, "Room %d returned to service", n);
    } else {
        printf("Only Available or Maintenance rooms can be toggled.\n");
        return;
    }
    saveRooms();
    printf("%s.\n", msg);
    logAction(actor, msg);
}

static void searchRoomsByType(void) {
    char t[20];
    if (!selectRoomType(t, sizeof t)) return;
    showRooms(1, t, false);
}

/* ------------------------------------------------------------------ */
/* Bookings                                                            */
/* ------------------------------------------------------------------ */
static int activeBookingsOf(const char *guest) {
    int c = 0;
    for (int i = 0; i < bookingCount; i++)
        if (strcmp(bookings[i].guest, guest) == 0 &&
            (bookings[i].status == BS_RESERVED || bookings[i].status == BS_CHECKEDIN)) c++;
    return c;
}

static void makeBooking(const char *guest, bool walkIn, const char *actor) {
    loadRooms(); loadBookings();
    if (bookingCount >= MAX_BOOKINGS) { printf("Booking database is full.\n"); return; }
    if (activeBookingsOf(guest) >= 3) { printf("A guest may hold at most 3 active bookings.\n"); return; }

    showRooms(1, NULL, false);
    int rn = readInt("Room number to book (0 to cancel): ", 0, 9999);
    if (!rn) return;
    int ri = findRoom(rn);
    if (ri < 0 || rooms[ri].status != RS_AVAILABLE) { printf("That room is not available.\n"); return; }
    int nights = readInt("Number of nights (1-30): ", 1, 30);

    char date[12], td[12];
    today(td);
    strcpy(date, td);
    if (!walkIn) {
        char in[32];
        for (;;) {
            readLine("Check-in date YYYY-MM-DD (Enter = today): ", in, sizeof in);
            trim(in);
            if (!in[0]) break;
            if (!isValidDate(in)) { printf("  Invalid date format.\n"); continue; }
            if (strcmp(in, td) < 0) { printf("  Date cannot be in the past.\n"); continue; }
            strcpy(date, in);
            break;
        }
    }
    char out[12];
    addDays(date, nights, out);
    float est = rooms[ri].price * (float)nights;
    printf("\nRoom %d (%s) | %s -> %s | %d night(s)\n", rn, rooms[ri].type, date, out, nights);
    printf("Estimated cost: $%.2f + %.0f%% VAT = $%.2f\n", est, VAT_RATE * 100, est * (1 + VAT_RATE));
    if (!confirm("Confirm booking? (y/n): ")) { printf("Booking cancelled.\n"); return; }

    Booking b;
    memset(&b, 0, sizeof b);
    b.id = nextBookingId();
    b.roomNumber = rn;
    snprintf(b.guest, sizeof b.guest, "%s", guest);
    b.nights = nights;
    strcpy(b.checkInDate, date);
    b.status = walkIn ? BS_CHECKEDIN : BS_RESERVED;
    b.rate = rooms[ri].price;
    rooms[ri].status = walkIn ? RS_OCCUPIED : RS_RESERVED;
    snprintf(rooms[ri].guestUsername, sizeof rooms[ri].guestUsername, "%s", guest);
    bookings[bookingCount++] = b;
    saveBookings(); saveRooms();
    printf("%s! Booking ID: %d\n", walkIn ? "Guest checked in" : "Reservation confirmed", b.id);
    char msg[120];
    snprintf(msg, sizeof msg, "%s booking %d (room %d) for %s", walkIn ? "Walk-in" : "Reserved", b.id, rn, guest);
    logAction(actor, msg);
}

static void checkInBooking(const char *actor) {
    showBookings(BS_RESERVED, NULL);
    int id = readInt("Booking ID to check in (0 to cancel): ", 0, 999999);
    if (!id) return;
    loadRooms();
    int bi = findBooking(id);
    if (bi < 0 || bookings[bi].status != BS_RESERVED) { printf("No such reservation.\n"); return; }
    char td[12];
    today(td);
    if (strcmp(bookings[bi].checkInDate, td) > 0)
        if (!confirm("Reservation is for a later date. Check in early anyway? (y/n): ")) return;
    int ri = findRoom(bookings[bi].roomNumber);
    if (ri < 0) { printf("Room record missing.\n"); return; }
    bookings[bi].status = BS_CHECKEDIN;
    strcpy(bookings[bi].checkInDate, td);
    rooms[ri].status = RS_OCCUPIED;
    saveBookings(); saveRooms();
    printf("Guest %s checked in to room %d.\n", bookings[bi].guest, bookings[bi].roomNumber);
    char msg[80]; snprintf(msg, sizeof msg, "Checked in booking %d", id);
    logAction(actor, msg);
}

static void checkOutBooking(const char *actor) {
    showBookings(BS_CHECKEDIN, NULL);
    int id = readInt("Booking ID to check out (0 to cancel): ", 0, 999999);
    if (!id) return;
    loadUsers(); loadRooms();
    int bi = findBooking(id);
    if (bi < 0 || bookings[bi].status != BS_CHECKEDIN) { printf("No such checked-in booking.\n"); return; }
    int ui = findUser(bookings[bi].guest);
    float pct = ui >= 0 ? discountForPoints(users[ui].loyaltyPoints) : 0.0f;
    Bill bill = computeBill(&bookings[bi], pct);
    printInvoice(&bookings[bi], &bill, true);

    printf("Payment method: 1. Cash  2. Card  3. Mobile Banking  4. Bank Transfer\n");
    int pm = readInt("Choice (0 to cancel): ", 0, 4);
    if (!pm) return;
    const char *pmNames[] = {"", "Cash", "Card", "Mobile Banking", "Bank Transfer"};
    snprintf(bookings[bi].paymentMethod, sizeof bookings[bi].paymentMethod, "%s", pmNames[pm]);
    bookings[bi].totalBilled = bill.total;
    today(bookings[bi].checkOutDate);
    bookings[bi].discountApplied = pct;
    bookings[bi].status = BS_CHECKEDOUT;
    int ri = findRoom(bookings[bi].roomNumber);
    if (ri >= 0) { rooms[ri].status = RS_AVAILABLE; strcpy(rooms[ri].guestUsername, "NONE"); }
    int earned = (int)(bill.total / 10.0f);
    if (ui >= 0) users[ui].loyaltyPoints += earned;
    saveBookings(); saveRooms(); saveUsers();
    printf("Payment received by %s. Guest earned %d loyalty points. Thank you!\n", pmNames[pm], earned);
    char msg[100]; snprintf(msg, sizeof msg, "Checked out booking %d, total $%.2f", id, bill.total);
    logAction(actor, msg);
}

static void cancelBooking(const char *actor, const char *guestFilter) {
    showBookings(BS_RESERVED, guestFilter);
    int id = readInt("Booking ID to cancel (0 to go back): ", 0, 999999);
    if (!id) return;
    loadRooms();
    int bi = findBooking(id);
    if (bi < 0 || bookings[bi].status != BS_RESERVED ||
        (guestFilter && strcmp(bookings[bi].guest, guestFilter) != 0)) {
        printf("No such reservation.\n");
        return;
    }
    if (!confirm("Cancel this reservation? (y/n): ")) return;
    bookings[bi].status = BS_CANCELLED;
    int ri = findRoom(bookings[bi].roomNumber);
    if (ri >= 0) { rooms[ri].status = RS_AVAILABLE; strcpy(rooms[ri].guestUsername, "NONE"); }
    saveBookings(); saveRooms();
    printf("Reservation %d cancelled.\n", id);
    char msg[60]; snprintf(msg, sizeof msg, "Cancelled booking %d", id);
    logAction(actor, msg);
}

static void addServiceToBooking(const char *actor, const char *guestFilter) {
    showBookings(BS_CHECKEDIN, guestFilter);
    int id = readInt("Booking ID (0 to cancel): ", 0, 999999);
    if (!id) return;
    int bi = findBooking(id);
    if (bi < 0 || bookings[bi].status != BS_CHECKEDIN ||
        (guestFilter && strcmp(bookings[bi].guest, guestFilter) != 0)) {
        printf("No such checked-in booking.\n");
        return;
    }
    loadOrders();
    if (orderCount >= MAX_ORDERS) { printf("Order database is full.\n"); return; }
    showServiceMenu();
    int it = readInt("Item number (0 to cancel): ", 0, MENU_COUNT);
    if (!it) return;
    int qty = readInt("Quantity (1-20): ", 1, 20);
    Order o;
    memset(&o, 0, sizeof o);
    o.bookingId = id;
    snprintf(o.item, sizeof o.item, "%s", serviceMenu[it - 1].name);
    o.qty = qty;
    o.unitPrice = serviceMenu[it - 1].price;
    orders[orderCount++] = o;
    bookings[bi].serviceCharge += (float)qty * o.unitPrice;
    saveOrders(); saveBookings();
    printf("Added %d x %s ($%.2f) to booking %d.\n", qty, o.item, qty * o.unitPrice, id);
    char msg[100]; snprintf(msg, sizeof msg, "Service %s x%d on booking %d", o.item, qty, id);
    logAction(actor, msg);
}

static void viewMyBill(const char *guest) {
    loadUsers(); loadBookings();
    int ui = findUser(guest);
    float pct = ui >= 0 ? discountForPoints(users[ui].loyaltyPoints) : 0.0f;
    bool any = false;
    for (int i = 0; i < bookingCount; i++) {
        if (strcmp(bookings[i].guest, guest) != 0 || bookings[i].status != BS_CHECKEDIN) continue;
        Bill bill = computeBill(&bookings[i], pct);
        printInvoice(&bookings[i], &bill, false);
        any = true;
    }
    if (!any) printf("You have no active stay at the moment.\n");
}

/* ------------------------------------------------------------------ */
/* Users (admin)                                                       */
/* ------------------------------------------------------------------ */
static void showUsers(int roleFilter, const char *search) {
    loadUsers();
    bool found = false;
    printf("\n%-16s %-13s %-26s %-18s %-8s\n", "Username", "Role", "Email", "Phone", "Status");
    line();
    for (int i = 0; i < userCount; i++) {
        if (roleFilter && users[i].role != roleFilter) continue;
        if (search) {
            char a[100], b2[100];
            snprintf(a, sizeof a, "%s", users[i].username); toLowerStr(a);
            snprintf(b2, sizeof b2, "%s", search); toLowerStr(b2);
            if (!strstr(a, b2)) continue;
        }
        printf("%-16s %-13s %-26s %-18s %-8s\n", users[i].username, roleName(users[i].role),
               users[i].email, users[i].phone, users[i].active ? "Active" : "Disabled");
        found = true;
    }
    if (!found) printf("No users found.\n");
}

static void createStaff(const char *actor) {
    printf("\n--- CREATE STAFF ACCOUNT ---\n1. Manager\n2. Receptionist\n0. Cancel\n");
    int c = readInt("Choice: ", 0, 2);
    if (!c) return;
    int role = c == 1 ? ROLE_MANAGER : ROLE_RECEPTIONIST;
    if (createAccount(role)) {
        loadUsers();
        char msg[100];
        snprintf(msg, sizeof msg, "Created %s account '%s'", roleName(role), users[userCount - 1].username);
        printf("%s account created.\n", roleName(role));
        logAction(actor, msg);
    }
}

static void toggleUser(const char *actor) {
    showUsers(0, NULL);
    char name[50];
    readLine("Username to activate/deactivate (blank to cancel): ", name, sizeof name);
    trim(name);
    if (!name[0]) return;
    int i = findUser(name);
    if (i < 0) { printf("User not found.\n"); return; }
    if (users[i].role == ROLE_ADMIN) { printf("The administrator account cannot be deactivated.\n"); return; }
    users[i].active = !users[i].active;
    saveUsers();
    printf("%s is now %s.\n", name, users[i].active ? "ACTIVE" : "DEACTIVATED");
    char msg[100]; snprintf(msg, sizeof msg, "%s account '%s'", users[i].active ? "Activated" : "Deactivated", name);
    logAction(actor, msg);
}

static void deleteUser(const char *actor) {
    showUsers(0, NULL);
    char name[50];
    readLine("Username to delete (blank to cancel): ", name, sizeof name);
    trim(name);
    if (!name[0]) return;
    int i = findUser(name);
    if (i < 0) { printf("User not found.\n"); return; }
    if (users[i].role == ROLE_ADMIN) { printf("The administrator account cannot be deleted.\n"); return; }
    loadBookings();
    if (activeBookingsOf(name) > 0) { printf("User has active bookings. Resolve them first.\n"); return; }
    if (!confirm("Delete this user permanently? (y/n): ")) return;
    for (int k = i; k < userCount - 1; k++) users[k] = users[k + 1];
    userCount--;
    saveUsers();
    printf("User deleted.\n");
    char msg[80]; snprintf(msg, sizeof msg, "Deleted user '%s'", name);
    logAction(actor, msg);
}

static void adminResetUserPassword(const char *actor) {
    char name[50];
    readLine("Username whose password to reset (blank to cancel): ", name, sizeof name);
    trim(name);
    if (!name[0]) return;
    loadUsers();
    int i = findUser(name);
    if (i < 0) { printf("User not found.\n"); return; }
    if (users[i].role == ROLE_ADMIN && strcmp(name, actor) != 0) { printf("You cannot reset another admin's password.\n"); return; }
    char np[50];
    getNewPassword(np);
    hashText(np, users[i].passwordHash);
    saveUsers();
    printf("Password updated for %s.\n", name);
    char msg[80]; snprintf(msg, sizeof msg, "Reset password for '%s'", name);
    logAction(actor, msg);
}

static void viewLogs(void) {
    printf("\n--- AUDIT LOG (latest 200 entries, file: %s) ---\n", LOG_FILE);
    int total = countRecords(LOG_FILE);
    if (total <= 0) { printf("No logs found.\n"); return; }
    int skip = total > 200 ? total - 200 : 0, idx = 0;
    char ln[CSV_LINE_LEN], fld[CSV_MAX_FIELDS][CSV_FIELD_LEN];
    FILE *f = openLoad(LOG_FILE, ln, sizeof ln);
    if (!f) return;
    while (nextRow(f, ln, sizeof ln, fld, 3)) {
        if (idx++ < skip) continue;
        printf("[%s] User: %s | Action: %s\n", fld[0], fld[1], fld[2]);
    }
    fclose(f);
}

/* ------------------------------------------------------------------ */
/* Feedback, shifts, reports                                           */
/* ------------------------------------------------------------------ */
static void submitFeedback(const char *guest) {
    loadBookings();
    bool stayed = false;
    for (int i = 0; i < bookingCount; i++)
        if (strcmp(bookings[i].guest, guest) == 0 &&
            (bookings[i].status == BS_CHECKEDIN || bookings[i].status == BS_CHECKEDOUT)) stayed = true;
    if (!stayed) { printf("Feedback is available after your stay begins.\n"); return; }
    loadFeedback();
    if (feedbackCount >= MAX_FEEDBACK) { printf("Feedback storage is full.\n"); return; }
    Feedback f;
    memset(&f, 0, sizeof f);
    snprintf(f.username, sizeof f.username, "%s", guest);
    f.rating = readInt("Rating (1 = poor ... 5 = excellent): ", 1, 5);
    readLine("Comment: ", f.comment, sizeof f.comment);
    trim(f.comment);
    today(f.date);
    feedbacks[feedbackCount++] = f;
    saveFeedback();
    printf("Thank you for your feedback!\n");
    logAction(guest, "Submitted feedback");
}

static void viewFeedback(void) {
    loadFeedback();
    printf("\n--- GUEST FEEDBACK ---\n");
    if (feedbackCount == 0) { printf("No feedback yet.\n"); return; }
    int sum = 0;
    for (int i = 0; i < feedbackCount; i++) {
        printf("[%s] %-14s %d/5  %s\n", feedbacks[i].date, feedbacks[i].username, feedbacks[i].rating, feedbacks[i].comment);
        sum += feedbacks[i].rating;
    }
    printf("Average rating: %.2f / 5 (%d reviews)\n", (float)sum / (float)feedbackCount, feedbackCount);
}

static void assignShift(const char *actor) {
    loadUsers();
    printf("\n--- ASSIGN STAFF SHIFT ---\n");
    printf("Staff members:\n");
    for (int i = 0; i < userCount; i++)
        if (users[i].role == ROLE_MANAGER || users[i].role == ROLE_RECEPTIONIST)
            printf("  %-16s (%s)\n", users[i].username, roleName(users[i].role));
    char name[50];
    readLine("Staff username (blank to cancel): ", name, sizeof name);
    trim(name);
    if (!name[0]) return;
    int ui = findUser(name);
    if (ui < 0 || (users[ui].role != ROLE_MANAGER && users[ui].role != ROLE_RECEPTIONIST)) {
        printf("Not a valid staff member.\n");
        return;
    }
    char date[32], td[12];
    today(td);
    for (;;) {
        readLine("Shift date YYYY-MM-DD: ", date, sizeof date);
        trim(date);
        if (!isValidDate(date)) { printf("  Invalid date.\n"); continue; }
        if (strcmp(date, td) < 0) { printf("  Date cannot be in the past.\n"); continue; }
        break;
    }
    loadShifts();
    for (int i = 0; i < shiftCount; i++)
        if (strcmp(shifts[i].staff, name) == 0 && strcmp(shifts[i].date, date) == 0) {
            printf("%s already has a shift on %s.\n", name, date);
            return;
        }
    if (shiftCount >= MAX_SHIFTS) { printf("Shift storage is full.\n"); return; }
    printf("1. %s\n2. %s\n3. %s\n", shiftNames[0], shiftNames[1], shiftNames[2]);
    int s = readInt("Shift: ", 1, 3);
    Shift sh;
    memset(&sh, 0, sizeof sh);
    snprintf(sh.staff, sizeof sh.staff, "%s", name);
    strcpy(sh.date, date);
    snprintf(sh.shift, sizeof sh.shift, "%s", shiftNames[s - 1]);
    shifts[shiftCount++] = sh;
    saveShifts();
    printf("Shift assigned.\n");
    char msg[100]; snprintf(msg, sizeof msg, "Assigned %s shift to %s on %s", sh.shift, name, date);
    logAction(actor, msg);
}

static void viewShifts(const char *staffFilter) {
    loadShifts();
    bool found = false;
    printf("\n--- SHIFT SCHEDULE ---\n%-16s %-12s %-24s\n", "Staff", "Date", "Shift");
    line();
    for (int i = 0; i < shiftCount; i++) {
        if (staffFilter && strcmp(shifts[i].staff, staffFilter) != 0) continue;
        printf("%-16s %-12s %-24s\n", shifts[i].staff, shifts[i].date, shifts[i].shift);
        found = true;
    }
    if (!found) printf("No shifts scheduled.\n");
}

static void showReport(void) {
    loadRooms(); loadBookings();
    int st[4] = {0, 0, 0, 0}, bs[4] = {0, 0, 0, 0};
    for (int i = 0; i < roomCount; i++) st[rooms[i].status]++;
    float revenue = 0;
    float typeRev[4] = {0, 0, 0, 0};
    int checkouts = 0;
    for (int i = 0; i < bookingCount; i++) {
        bs[bookings[i].status]++;
        if (bookings[i].status == BS_CHECKEDOUT) {
            revenue += bookings[i].totalBilled;
            checkouts++;
            int ri = findRoom(bookings[i].roomNumber);
            if (ri >= 0)
                for (int t = 0; t < 4; t++)
                    if (strcmp(rooms[ri].type, roomTypes[t]) == 0) typeRev[t] += bookings[i].totalBilled;
        }
    }
    int usable = roomCount - st[RS_MAINTENANCE];
    printf("\n========== HOTEL REPORT ==========\n");
    printf("Rooms: %d total | %d available | %d reserved | %d occupied | %d maintenance\n",
           roomCount, st[0], st[1], st[2], st[3]);
    printf("Occupancy rate: %.1f%%\n", usable > 0 ? 100.0f * (float)st[RS_OCCUPIED] / (float)usable : 0.0f);
    printf("Bookings: %d reserved | %d checked-in | %d checked-out | %d cancelled\n", bs[0], bs[1], bs[2], bs[3]);
    printf("Total revenue (incl. VAT): $%.2f\n", revenue);
    if (checkouts) printf("Average bill: $%.2f\n", revenue / (float)checkouts);
    printf("Revenue by room type:\n");
    for (int t = 0; t < 4; t++) printf("  %-8s $%.2f\n", roomTypes[t], typeRev[t]);
    printf("==================================\n");
}

/* ------------------------------------------------------------------ */
/* Extra helpers for staff features                                    */
/* ------------------------------------------------------------------ */
static time_t dateToTime(const char *d) {
    struct tm t;
    memset(&t, 0, sizeof t);
    sscanf(d, "%4d-%2d-%2d", &t.tm_year, &t.tm_mon, &t.tm_mday);
    t.tm_year -= 1900;
    t.tm_mon  -= 1;
    t.tm_hour = 12;
    t.tm_isdst = -1;
    return mktime(&t);
}

static int dateDiffDays(const char *from, const char *to) {
    double d = difftime(dateToTime(to), dateToTime(from)) / 86400.0;
    return (int)(d + (d >= 0 ? 0.5 : -0.5));
}

static const char *tierShort(int pts) {
    if (pts >= 500) return "Gold";
    if (pts >= 200) return "Silver";
    return "Standard";
}

static bool copyFile(const char *src, const char *dst) {
    FILE *a = fopen(src, "rb");
    if (!a) return false;
    FILE *b = fopen(dst, "wb");
    if (!b) { fclose(a); return false; }
    char buf[4096];
    size_t n;
    while ((n = fread(buf, 1, sizeof buf, a)) > 0) fwrite(buf, 1, n, b);
    fclose(a);
    fclose(b);
    return true;
}

/* ------------------------------------------------------------------ */
/* Notice board                                                        */
/* ------------------------------------------------------------------ */
static void postNotice(const char *actor) {
    loadNotices();
    if (noticeCount >= MAX_NOTICES) { printf("Notice board is full. Ask the admin to delete old notices.\n"); return; }
    Notice n;
    memset(&n, 0, sizeof n);
    snprintf(n.author, sizeof n.author, "%s", actor);
    readLine("Notice text (blank to cancel): ", n.text, sizeof n.text);
    trim(n.text);
    if (!n.text[0]) return;
    today(n.date);
    notices[noticeCount++] = n;
    saveNotices();
    printf("Notice posted. Staff will see it when they log in.\n");
    logAction(actor, "Posted a notice");
}

static void showNotices(bool verbose) {
    loadNotices();
    if (noticeCount == 0) { if (verbose) printf("\nNo notices posted.\n"); return; }
    printf("\n--- NOTICE BOARD ---\n");
    for (int i = 0; i < noticeCount; i++)
        printf("%2d. [%s] %s: %s\n", i + 1, notices[i].date, notices[i].author, notices[i].text);
}

static void deleteNotice(const char *actor) {
    showNotices(true);
    if (noticeCount == 0) return;
    int n = readInt("Notice number to delete (0 to cancel): ", 0, noticeCount);
    if (!n) return;
    for (int k = n - 1; k < noticeCount - 1; k++) notices[k] = notices[k + 1];
    noticeCount--;
    saveNotices();
    printf("Notice deleted.\n");
    logAction(actor, "Deleted a notice");
}

/* ------------------------------------------------------------------ */
/* Rooms and stays (staff)                                             */
/* ------------------------------------------------------------------ */
static void roomBoard(void) {
    loadRooms();
    printf("\n--- ROOM STATUS BOARD ---\n(A = Available, R = Reserved, O = Occupied, M = Maintenance)\n");
    if (roomCount == 0) { printf("No rooms configured.\n"); return; }
    int cnt[4] = {0, 0, 0, 0};
    for (int f = 0; f < 100; f++) {
        bool any = false;
        for (int i = 0; i < roomCount; i++) {
            if (rooms[i].number / 100 != f) continue;
            if (!any) { printf("Floor %2d: ", f); any = true; }
            printf("[%d:%c] ", rooms[i].number, "AROM"[rooms[i].status]);
            cnt[rooms[i].status]++;
        }
        if (any) printf("\n");
    }
    printf("Total %d | A:%d R:%d O:%d M:%d\n", roomCount, cnt[0], cnt[1], cnt[2], cnt[3]);
}

static void todaysMovement(void) {
    loadBookings();
    char td[12], out[12];
    today(td);
    bool any = false;
    printf("\n--- TODAY'S ARRIVALS (%s) ---", td);
    printBookingHeader();
    for (int i = 0; i < bookingCount; i++) {
        Booking *b = &bookings[i];
        if (b->status != BS_RESERVED || strcmp(b->checkInDate, td) > 0) continue;
        printBookingRow(b);
        if (strcmp(b->checkInDate, td) < 0) printf("       ^ late arrival (booked for %s)\n", b->checkInDate);
        any = true;
    }
    if (!any) printf("No arrivals expected.\n");

    any = false;
    printf("\n--- TODAY'S DEPARTURES (%s) ---", td);
    printBookingHeader();
    for (int i = 0; i < bookingCount; i++) {
        Booking *b = &bookings[i];
        if (b->status != BS_CHECKEDIN) continue;
        addDays(b->checkInDate, b->nights, out);
        if (strcmp(out, td) != 0) continue;
        printBookingRow(b);
        any = true;
    }
    if (!any) printf("No departures expected.\n");
}

static void overdueStays(void) {
    loadBookings();
    char td[12], out[12];
    today(td);
    bool any = false;
    printf("\n--- OVERDUE STAYS ---");
    printBookingHeader();
    for (int i = 0; i < bookingCount; i++) {
        Booking *b = &bookings[i];
        if (b->status != BS_CHECKEDIN) continue;
        addDays(b->checkInDate, b->nights, out);
        if (strcmp(out, td) >= 0) continue;
        printBookingRow(b);
        printf("       ^ should have left on %s (%d day(s) overdue)\n", out, dateDiffDays(out, td));
        any = true;
    }
    if (!any) printf("No overdue stays.\n");
}

static void extendStay(const char *actor) {
    showBookings(BS_CHECKEDIN, NULL);
    int id = readInt("Booking ID to extend (0 to cancel): ", 0, 999999);
    if (!id) return;
    int bi = findBooking(id);
    if (bi < 0 || bookings[bi].status != BS_CHECKEDIN) { printf("No such checked-in booking.\n"); return; }
    int extra = readInt("Extra nights (1-14): ", 1, 14);
    if (bookings[bi].nights + extra > 60) { printf("A stay cannot exceed 60 nights.\n"); return; }
    bookings[bi].nights += extra;
    saveBookings();
    char out[12];
    addDays(bookings[bi].checkInDate, bookings[bi].nights, out);
    printf("Stay extended. New check-out date: %s (%d nights total).\n", out, bookings[bi].nights);
    char msg[100]; snprintf(msg, sizeof msg, "Extended booking %d by %d night(s)", id, extra);
    logAction(actor, msg);
}

static void changeRoom(const char *actor) {
    showBookings(BS_CHECKEDIN, NULL);
    int id = readInt("Booking ID to transfer (0 to cancel): ", 0, 999999);
    if (!id) return;
    int bi = findBooking(id);
    if (bi < 0 || bookings[bi].status != BS_CHECKEDIN) { printf("No such checked-in booking.\n"); return; }
    showRooms(1, NULL, false);
    int rn = readInt("New room number (0 to cancel): ", 0, 9999);
    if (!rn) return;
    int ni = findRoom(rn);
    if (ni < 0 || rooms[ni].status != RS_AVAILABLE) { printf("That room is not available.\n"); return; }
    int oi = findRoom(bookings[bi].roomNumber);
    printf("Moving %s from room %d to room %d. New rate: $%.2f per night (applies to the whole stay).\n",
           bookings[bi].guest, bookings[bi].roomNumber, rn, rooms[ni].price);
    if (!confirm("Confirm room change? (y/n): ")) return;
    if (oi >= 0) { rooms[oi].status = RS_AVAILABLE; strcpy(rooms[oi].guestUsername, "NONE"); }
    rooms[ni].status = RS_OCCUPIED;
    snprintf(rooms[ni].guestUsername, sizeof rooms[ni].guestUsername, "%s", bookings[bi].guest);
    int oldRoom = bookings[bi].roomNumber;
    bookings[bi].roomNumber = rn;
    bookings[bi].rate = rooms[ni].price;
    saveBookings(); saveRooms();
    printf("Room changed successfully.\n");
    char msg[100]; snprintf(msg, sizeof msg, "Moved booking %d from room %d to %d", id, oldRoom, rn);
    logAction(actor, msg);
}

static void registerWalkInGuest(const char *actor) {
    printf("\n--- REGISTER WALK-IN GUEST ---\n");
    if (createAccount(ROLE_GUEST)) {
        loadUsers();
        char msg[100];
        snprintf(msg, sizeof msg, "Registered walk-in guest '%s'", users[userCount - 1].username);
        printf("Guest account created. You can now use Walk-in Check-In.\n");
        logAction(actor, msg);
    }
}

static void reprintInvoice(const char *actor) {
    showBookings(BS_CHECKEDOUT, NULL);
    int id = readInt("Booking ID to reprint (0 to cancel): ", 0, 999999);
    if (!id) return;
    int bi = findBooking(id);
    if (bi < 0 || bookings[bi].status != BS_CHECKEDOUT) { printf("No such completed stay.\n"); return; }
    Bill bill = computeBill(&bookings[bi], bookings[bi].discountApplied);
    printInvoice(&bookings[bi], &bill, true);
    printf("Paid by %s on %s.\n", bookings[bi].paymentMethod[0] ? bookings[bi].paymentMethod : "-",
           bookings[bi].checkOutDate[0] ? bookings[bi].checkOutDate : "-");
    char msg[60]; snprintf(msg, sizeof msg, "Reprinted invoice %d", id);
    logAction(actor, msg);
}

/* ------------------------------------------------------------------ */
/* Users (staff views)                                                 */
/* ------------------------------------------------------------------ */
static void viewUserDetails(bool guestsOnly) {
    char name[50];
    readLine("Username: ", name, sizeof name);
    trim(name);
    loadUsers();
    int i = findUser(name);
    if (i < 0 || (guestsOnly && users[i].role != ROLE_GUEST)) { printf("User not found.\n"); return; }
    User *u = &users[i];
    printf("\n--- USER DETAILS ---\n");
    printf("Username     : %s\nRole         : %s\nEmail        : %s\nPhone        : %s\n", u->username, roleName(u->role), u->email, u->phone);
    printf("Status       : %s\nMember since : %s\n", u->active ? "Active" : "Deactivated", u->createdDate);
    if (u->role == ROLE_GUEST) {
        printf("Loyalty      : %d points - %s\n", u->loyaltyPoints, tierName(u->loyaltyPoints));
        loadBookings();
        float spent = 0;
        for (int k = 0; k < bookingCount; k++)
            if (strcmp(bookings[k].guest, name) == 0 && bookings[k].status == BS_CHECKEDOUT) spent += bookings[k].totalBilled;
        printf("Total spent  : $%.2f\n", spent);
        showBookings(-1, name);
    }
}

static void adminEditContact(const char *actor) {
    char name[50];
    readLine("Username to edit (blank to cancel): ", name, sizeof name);
    trim(name);
    if (!name[0]) return;
    loadUsers();
    int i = findUser(name);
    if (i < 0) { printf("User not found.\n"); return; }
    printf("\n1. Change Email\n2. Change Phone\n0. Back\n");
    int c = readInt("Choice: ", 0, 2);
    char msg[100];
    if (c == 1) {
        char buf[100];
        readLine("New Email (@gmail.com or @diu.edu.bd): ", buf, sizeof buf);
        trim(buf);
        if (!isValidEmail(buf)) { printf("Invalid email.\n"); return; }
        char a[100], b2[100];
        snprintf(a, sizeof a, "%s", buf); toLowerStr(a);
        for (int k = 0; k < userCount; k++) {
            snprintf(b2, sizeof b2, "%s", users[k].email); toLowerStr(b2);
            if (k != i && strcmp(a, b2) == 0) { printf("That email is already registered.\n"); return; }
        }
        snprintf(users[i].email, sizeof users[i].email, "%s", buf);
        snprintf(msg, sizeof msg, "Changed email of '%s'", name);
    } else if (c == 2) {
        inputPhone(users[i].phone, sizeof users[i].phone);
        snprintf(msg, sizeof msg, "Changed phone of '%s'", name);
    } else return;
    saveUsers();
    printf("Contact details updated.\n");
    logAction(actor, msg);
}

static void guestList(void) {
    loadUsers(); loadBookings();
    int idx[MAX_USERS], n = 0;
    for (int i = 0; i < userCount; i++) if (users[i].role == ROLE_GUEST) idx[n++] = i;
    for (int a = 0; a < n - 1; a++)
        for (int b = 0; b < n - 1 - a; b++)
            if (users[idx[b]].loyaltyPoints < users[idx[b + 1]].loyaltyPoints) {
                int t = idx[b]; idx[b] = idx[b + 1]; idx[b + 1] = t;
            }
    printf("\n--- GUEST LIST (highest loyalty first) ---\n");
    printf("%-16s %-18s %-8s %-9s %-7s %-8s\n", "Username", "Phone", "Points", "Tier", "Active", "Account");
    line();
    for (int k = 0; k < n; k++) {
        User *u = &users[idx[k]];
        printf("%-16s %-18s %-8d %-9s %-7d %-8s\n", u->username, u->phone, u->loyaltyPoints,
               tierShort(u->loyaltyPoints), activeBookingsOf(u->username), u->active ? "Active" : "Disabled");
    }
    if (n == 0) printf("No guests registered yet.\n");
}

/* ------------------------------------------------------------------ */
/* Reports, logs, data tools                                           */
/* ------------------------------------------------------------------ */
static void revenueReport(void) {
    char key[32], td[12];
    today(td);
    readLine("Date (YYYY-MM-DD) or month (YYYY-MM); Enter = today: ", key, sizeof key);
    trim(key);
    if (!key[0]) strcpy(key, td);
    bool ok = false;
    if (strlen(key) == 10) ok = isValidDate(key);
    else if (strlen(key) == 7 && key[4] == '-') {
        ok = true;
        for (int i = 0; i < 7; i++) if (i != 4 && !isdigit((unsigned char)key[i])) ok = false;
        int m = atoi(key + 5);
        if (m < 1 || m > 12) ok = false;
    }
    if (!ok) { printf("Invalid date or month.\n"); return; }

    loadBookings();
    const char *pm[] = {"Cash", "Card", "Mobile Banking", "Bank Transfer"};
    float pmSum[4] = {0, 0, 0, 0}, total = 0, services = 0;
    int count = 0;
    printf("\n--- REVENUE FOR %s ---\n", key);
    printf("%-6s %-6s %-15s %-11s %-15s %-10s\n", "ID", "Room", "Guest", "Check-out", "Payment", "Total");
    line();
    for (int i = 0; i < bookingCount; i++) {
        Booking *b = &bookings[i];
        if (b->status != BS_CHECKEDOUT || strncmp(b->checkOutDate, key, strlen(key)) != 0) continue;
        printf("%-6d %-6d %-15s %-11s %-15s $%-9.2f\n", b->id, b->roomNumber, b->guest, b->checkOutDate, b->paymentMethod, b->totalBilled);
        total += b->totalBilled;
        services += b->serviceCharge;
        count++;
        for (int k = 0; k < 4; k++) if (strcmp(b->paymentMethod, pm[k]) == 0) pmSum[k] += b->totalBilled;
    }
    if (!count) { printf("No completed stays in this period.\n"); return; }
    line();
    printf("Stays: %d | Revenue (incl. VAT): $%.2f | Services sold: $%.2f | Average: $%.2f\n", count, total, services, total / (float)count);
    for (int k = 0; k < 4; k++) printf("  %-15s $%.2f\n", pm[k], pmSum[k]);
}

static void systemStats(void) {
    loadUsers(); loadRooms(); loadBookings(); loadOrders(); loadFeedback(); loadShifts(); loadNotices();
    int byRole[5] = {0, 0, 0, 0, 0}, disabled = 0;
    for (int i = 0; i < userCount; i++) {
        if (users[i].role >= 1 && users[i].role <= 4) byRole[users[i].role]++;
        if (!users[i].active) disabled++;
    }
    int logLines = countRecords(LOG_FILE);
    if (logLines < 0) logLines = 0;
    printf("\n========== SYSTEM STATISTICS ==========\n");
    printf("Users      : %d (Admin %d, Manager %d, Receptionist %d, Guest %d) | %d disabled\n",
           userCount, byRole[1], byRole[2], byRole[3], byRole[4], disabled);
    printf("Rooms      : %d\nBookings   : %d\nService orders: %d\n", roomCount, bookingCount, orderCount);
    printf("Feedback   : %d\nShifts     : %d\nNotices    : %d\nAudit log  : %d entries\n", feedbackCount, shiftCount, noticeCount, logLines);
    printf("=======================================\n");
}

static void searchLogs(void) {
    char key[60];
    readLine("Search keyword (user, action, date...): ", key, sizeof key);
    trim(key);
    if (!key[0]) return;
    toLowerStr(key);
    char ln[CSV_LINE_LEN], fld[CSV_MAX_FIELDS][CSV_FIELD_LEN];
    FILE *f = openLoad(LOG_FILE, ln, sizeof ln);
    if (!f) { printf("No logs found.\n"); return; }
    int hits = 0;
    printf("\n--- LOG SEARCH: '%s' ---\n", key);
    while (nextRow(f, ln, sizeof ln, fld, 3)) {
        char low[CSV_FIELD_LEN * 3 + 4];
        snprintf(low, sizeof low, "%s %s %s", fld[0], fld[1], fld[2]);
        toLowerStr(low);
        if (strstr(low, key)) { printf("[%s] User: %s | Action: %s\n", fld[0], fld[1], fld[2]); hits++; }
    }
    fclose(f);
    printf("%d matching entr%s.\n", hits, hits == 1 ? "y" : "ies");
}

static void staffActivity(void) {
    loadUsers();
    printf("\n--- STAFF ACTIVITY SUMMARY (from %s) ---\n", LOG_FILE);
    printf("%-16s %-13s %-7s %-10s %-11s %-7s\n", "Staff", "Role", "Logins", "Check-ins", "Check-outs", "Actions");
    line();
    bool any = false;
    for (int i = 0; i < userCount; i++) {
        if (users[i].role != ROLE_MANAGER && users[i].role != ROLE_RECEPTIONIST) continue;
        int total = 0, logins = 0, ci = 0, co = 0;
        char ln[CSV_LINE_LEN], fld[CSV_MAX_FIELDS][CSV_FIELD_LEN];
        FILE *f = openLoad(LOG_FILE, ln, sizeof ln);
        if (f) {
            while (nextRow(f, ln, sizeof ln, fld, 3)) {
                if (strcmp(fld[1], users[i].username) != 0) continue;
                total++;
                if (strcmp(fld[2], "Logged in") == 0) logins++;
                else if (strncmp(fld[2], "Checked in", 10) == 0 || strncmp(fld[2], "Walk-in", 7) == 0) ci++;
                else if (strncmp(fld[2], "Checked out", 11) == 0) co++;
            }
            fclose(f);
        }
        printf("%-16s %-13s %-7d %-10d %-11d %-7d\n", users[i].username, roleName(users[i].role), logins, ci, co, total);
        any = true;
    }
    if (!any) printf("No staff accounts.\n");
}

static void lowRatedFeedback(void) {
    loadFeedback();
    bool any = false;
    printf("\n--- LOW-RATED FEEDBACK (2 stars or less) ---\n");
    for (int i = 0; i < feedbackCount; i++) {
        if (feedbacks[i].rating > 2) continue;
        printf("[%s] %-14s %d/5  %s\n", feedbacks[i].date, feedbacks[i].username, feedbacks[i].rating, feedbacks[i].comment);
        any = true;
    }
    if (!any) printf("No low-rated feedback. Great!\n");
}

static void cancelShift(const char *actor) {
    loadShifts();
    if (shiftCount == 0) { printf("No shifts scheduled.\n"); return; }
    viewShifts(NULL);
    char name[50], date[32];
    readLine("Staff username (blank to cancel): ", name, sizeof name);
    trim(name);
    if (!name[0]) return;
    readLine("Shift date YYYY-MM-DD: ", date, sizeof date);
    trim(date);
    for (int i = 0; i < shiftCount; i++) {
        if (strcmp(shifts[i].staff, name) == 0 && strcmp(shifts[i].date, date) == 0) {
            for (int k = i; k < shiftCount - 1; k++) shifts[k] = shifts[k + 1];
            shiftCount--;
            saveShifts();
            printf("Shift removed.\n");
            char msg[100]; snprintf(msg, sizeof msg, "Cancelled shift of %s on %s", name, date);
            logAction(actor, msg);
            return;
        }
    }
    printf("No such shift found.\n");
}

static void dataFilesInfo(const char *actor) {
    const char *files[] = {USER_FILE, ROOM_FILE, BOOKING_FILE, ORDER_FILE, FEEDBACK_FILE, SHIFT_FILE, NOTICE_FILE, LOG_FILE};
    int n = (int)(sizeof(files) / sizeof(files[0]));
    char cwd[512];
    printf("\n--- DATA FILES (CSV) ---\n");
    if (getcwd(cwd, sizeof cwd)) printf("Saved in this folder: %s\n", cwd);
    printf("(Open them with Notepad or Excel. Do not edit while the program is running.)\n\n");
    printf("%-16s %-9s %-10s\n", "File", "Records", "Size");
    line();
    for (int i = 0; i < n; i++) {
        int recs = countRecords(files[i]);
        long size = -1;
        FILE *f = fopen(files[i], "rb");
        if (f) { fseek(f, 0, SEEK_END); size = ftell(f); fclose(f); }
        if (recs < 0) printf("%-16s %-9s %-10s\n", files[i], "-", "missing");
        else printf("%-16s %-9d %ld bytes\n", files[i], recs, size);
    }
    logAction(actor, "Viewed data file information");
}

static void backupRestore(const char *actor) {
    const char *files[] = {USER_FILE, ROOM_FILE, BOOKING_FILE, ORDER_FILE, FEEDBACK_FILE, SHIFT_FILE, NOTICE_FILE, LOG_FILE};
    int n = (int)(sizeof(files) / sizeof(files[0]));
    printf("\n1. Create Backup (.bak copies of every CSV file)\n2. Restore From Backup\n0. Back\n");
    int c = readInt("Choice: ", 0, 2);
    char dst[64];
    int done = 0;
    if (c == 1) {
        for (int i = 0; i < n; i++) {
            snprintf(dst, sizeof dst, "%s.bak", files[i]);
            if (copyFile(files[i], dst)) done++;
        }
        printf("Backup complete: %d file(s) saved as *.csv.bak\n", done);
        logAction(actor, "Created data backup");
    } else if (c == 2) {
        if (!confirm("This overwrites current data with the last backup. Continue? (y/n): ")) return;
        for (int i = 0; i < n; i++) {
            snprintf(dst, sizeof dst, "%s.bak", files[i]);
            if (copyFile(dst, files[i])) done++;
        }
        if (done) { printf("Restore complete: %d file(s) restored.\n", done); logAction(actor, "Restored data from backup"); }
        else printf("No backup files found.\n");
    }
}

/* ------------------------------------------------------------------ */
/* Dashboards (Admin, Manager, Receptionist)                           */
/* ------------------------------------------------------------------ */
static void printMenu(const char *title, const char *me, const char *const items[], int n) {
    printf("\n=== %s DASHBOARD [%s] ===\n", title, me);
    int rows = (n + 1) / 2;
    for (int r = 0; r < rows; r++) {
        printf(" %2d. %-30s", r + 1, items[r]);
        if (r + rows < n) printf(" %2d. %s", r + rows + 1, items[r + rows]);
        printf("\n");
    }
    printf("  0. Logout\n");
}

static void adminDashboard(const char *me) {
    static const char *const items[] = {
        "View All Users", "Search User", "User Details & History", "Create Staff Account",
        "Edit User Email/Phone", "Activate/Deactivate User", "Delete User", "Reset User Password",
        "Add Room", "Edit Room", "Delete Room", "View All Rooms", "Room Status Board",
        "View All Bookings", "Hotel Report", "Revenue Report (Day/Month)", "System Statistics",
        "View Audit Logs", "Search Audit Logs", "Staff Activity Summary", "Post Notice",
        "Delete Notices", "View Guest Feedback", "View Shift Schedule", "Data Files & Location",
        "Backup / Restore Data", "Change My Password"
    };
    const int n = (int)(sizeof(items) / sizeof(items[0]));
    int c;
    do {
        printMenu("ADMIN", me, items, n);
        c = readInt("Choice: ", 0, n);
        switch (c) {
            case 1: showUsers(0, NULL); break;
            case 2: { char s[50]; readLine("Search username: ", s, sizeof s); trim(s); showUsers(0, s); } break;
            case 3: viewUserDetails(false); break;
            case 4: createStaff(me); break;
            case 5: adminEditContact(me); break;
            case 6: toggleUser(me); break;
            case 7: deleteUser(me); break;
            case 8: adminResetUserPassword(me); break;
            case 9: addRoom(me); break;
            case 10: editRoom(me, false); break;
            case 11: deleteRoom(me); break;
            case 12: showRooms(0, NULL, true); break;
            case 13: roomBoard(); break;
            case 14: showBookings(-1, NULL); break;
            case 15: showReport(); break;
            case 16: revenueReport(); break;
            case 17: systemStats(); break;
            case 18: viewLogs(); break;
            case 19: searchLogs(); break;
            case 20: staffActivity(); break;
            case 21: postNotice(me); break;
            case 22: deleteNotice(me); break;
            case 23: viewFeedback(); break;
            case 24: viewShifts(NULL); break;
            case 25: dataFilesInfo(me); break;
            case 26: backupRestore(me); break;
            case 27: changePassword(me); break;
        }
    } while (c != 0);
    logAction(me, "Logged out");
}

static void managerDashboard(const char *me) {
    static const char *const items[] = {
        "View All Rooms", "View Available Rooms", "Room Status Board", "Toggle Room Maintenance",
        "Update Room Price", "View All Bookings", "Today's Arrivals/Departures", "Overdue Stays",
        "Hotel Report", "Revenue Report (Day/Month)", "Guest List & Loyalty", "View Guest Feedback",
        "Low-Rated Feedback Alerts", "Assign Staff Shift", "View All Shifts", "Cancel Staff Shift",
        "View Staff List", "Staff Activity Summary", "Post Notice", "View Notice Board",
        "View My Profile", "Change My Password"
    };
    const int n = (int)(sizeof(items) / sizeof(items[0]));
    int c;
    do {
        printMenu("MANAGER", me, items, n);
        c = readInt("Choice: ", 0, n);
        switch (c) {
            case 1: showRooms(0, NULL, true); break;
            case 2: showRooms(1, NULL, false); break;
            case 3: roomBoard(); break;
            case 4: setRoomMaintenance(me); break;
            case 5: editRoom(me, true); break;
            case 6: showBookings(-1, NULL); break;
            case 7: todaysMovement(); break;
            case 8: overdueStays(); break;
            case 9: showReport(); break;
            case 10: revenueReport(); break;
            case 11: guestList(); break;
            case 12: viewFeedback(); break;
            case 13: lowRatedFeedback(); break;
            case 14: assignShift(me); break;
            case 15: viewShifts(NULL); break;
            case 16: cancelShift(me); break;
            case 17: showUsers(ROLE_MANAGER, NULL); showUsers(ROLE_RECEPTIONIST, NULL); break;
            case 18: staffActivity(); break;
            case 19: postNotice(me); break;
            case 20: showNotices(true); break;
            case 21: viewProfile(me); break;
            case 22: changePassword(me); break;
        }
    } while (c != 0);
    logAction(me, "Logged out");
}

static void receptionistDashboard(const char *me) {
    static const char *const items[] = {
        "View Available Rooms", "Room Status Board", "Register Walk-in Guest", "Walk-in Check-In",
        "Check-In Reservation", "Check-Out & Billing", "Add Service to Stay", "Extend Stay",
        "Change Room (Transfer)", "View Current Guests", "View Reservations", "Today's Arrivals/Departures",
        "Overdue Stays", "Cancel Reservation", "Search Bookings by Guest", "Reprint Invoice",
        "Guest Lookup", "View Notice Board", "View My Shifts", "View My Profile", "Change My Password"
    };
    const int n = (int)(sizeof(items) / sizeof(items[0]));
    int c;
    do {
        printMenu("RECEPTIONIST", me, items, n);
        c = readInt("Choice: ", 0, n);
        switch (c) {
            case 1: showRooms(1, NULL, false); break;
            case 2: roomBoard(); break;
            case 3: registerWalkInGuest(me); break;
            case 4: {
                char g[50];
                readLine("Guest username: ", g, sizeof g); trim(g);
                loadUsers();
                int i = findUser(g);
                if (i < 0 || users[i].role != ROLE_GUEST || !users[i].active)
                    printf("No active guest account with that username. Use 'Register Walk-in Guest' first.\n");
                else makeBooking(g, true, me);
            } break;
            case 5: checkInBooking(me); break;
            case 6: checkOutBooking(me); break;
            case 7: addServiceToBooking(me, NULL); break;
            case 8: extendStay(me); break;
            case 9: changeRoom(me); break;
            case 10: showBookings(BS_CHECKEDIN, NULL); break;
            case 11: showBookings(BS_RESERVED, NULL); break;
            case 12: todaysMovement(); break;
            case 13: overdueStays(); break;
            case 14: cancelBooking(me, NULL); break;
            case 15: { char g[50]; readLine("Guest username: ", g, sizeof g); trim(g); showBookings(-1, g); } break;
            case 16: reprintInvoice(me); break;
            case 17: viewUserDetails(true); break;
            case 18: showNotices(true); break;
            case 19: viewShifts(me); break;
            case 20: viewProfile(me); break;
            case 21: changePassword(me); break;
        }
    } while (c != 0);
    logAction(me, "Logged out");
}

static void guestDashboard(const char *me) {
    int c;
    do {
        printf("\n=== GUEST DASHBOARD [%s] ===\n", me);
        printf(" 1. My Profile               7. Cancel Reservation\n");
        printf(" 2. Edit Profile             8. Order Room Service\n");
        printf(" 3. View Available Rooms     9. View Current Bill\n");
        printf(" 4. Search Rooms by Type    10. Submit Feedback\n");
        printf(" 5. Book a Room             11. Loyalty Points & Tier\n");
        printf(" 6. My Booking History      12. Change My Password\n");
        printf(" 0. Logout\n");
        c = readInt("Choice: ", 0, 12);
        switch (c) {
            case 1: viewProfile(me); break;
            case 2: editProfile(me); break;
            case 3: showRooms(1, NULL, false); break;
            case 4: searchRoomsByType(); break;
            case 5: makeBooking(me, false, me); break;
            case 6: showBookings(-1, me); break;
            case 7: cancelBooking(me, me); break;
            case 8: addServiceToBooking(me, me); break;
            case 9: viewMyBill(me); break;
            case 10: submitFeedback(me); break;
            case 11: {
                loadUsers();
                int i = findUser(me);
                if (i >= 0) printf("\nPoints: %d\nTier  : %s\n(You earn 1 point per $10 spent.)\n", users[i].loyaltyPoints, tierName(users[i].loyaltyPoints));
            } break;
            case 12: changePassword(me); break;
        }
    } while (c != 0);
    logAction(me, "Logged out");
}

/* ------------------------------------------------------------------ */
/* Login                                                               */
/* ------------------------------------------------------------------ */
static void loginUser(void) {
    char name[50], pw[50], h[20];
    printf("\n--- LOGIN ---\n");
    for (int attempt = 1; attempt <= MAX_LOGIN_ATTEMPTS; attempt++) {
        readLine("Username: ", name, sizeof name);
        trim(name);
        readPassword("Password: ", pw, sizeof pw);
        hashText(pw, h);
        loadUsers();
        int i = findUser(name);
        if (i >= 0 && strcmp(users[i].passwordHash, h) == 0) {
            if (!users[i].active) {
                printf("This account is deactivated. Contact the administrator.\n");
                logAction(name, "Login blocked (account deactivated)");
                return;
            }
            char me[50];
            snprintf(me, sizeof me, "%s", users[i].username);
            int role = users[i].role;
            printf("\nLogin successful. Welcome, %s (%s)!\n", me, roleName(role));
            logAction(me, "Logged in");
            if (role != ROLE_GUEST) showNotices(false);
            switch (role) {
                case ROLE_ADMIN: adminDashboard(me); break;
                case ROLE_MANAGER: managerDashboard(me); break;
                case ROLE_RECEPTIONIST: receptionistDashboard(me); break;
                case ROLE_GUEST: guestDashboard(me); break;
                default: printf("Invalid role assignment.\n");
            }
            return;
        }
        printf("Invalid username or password. (Attempt %d of %d)\n", attempt, MAX_LOGIN_ATTEMPTS);
        logAction(name[0] ? name : "unknown", "Failed login attempt");
    }
    printf("Too many failed attempts. Returning to main menu.\n");
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */
int main(void) {
    ensureDefaults();
    int c;
    do {
        printf("\n====================================\n");
        printf("   %s\n", HOTEL_NAME);
        printf("====================================\n");
        printf("1. Register (Guest)\n2. Login\n3. Forgot Password\n4. Browse Rooms & Rates\n5. Exit\n");
        c = readInt("Enter your choice: ", 1, 5);
        switch (c) {
            case 1: registerUser(); break;
            case 2: loginUser(); break;
            case 3: resetPassword(); break;
            case 4: showRooms(1, NULL, false); break;
            case 5: printf("Thank you for choosing %s. Goodbye!\n", HOTEL_NAME); break;
        }
    } while (c != 5);
    return 0;
}
