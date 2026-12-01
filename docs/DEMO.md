# Recording the Califnco demo

Goal (assignment §Submission): **Mobile app → order → appears in Admin automatically → Firestore shows it → admin updates → app reflects it.** About 3–4 minutes.

## Before recording

- Command deployed and signed in as `admin@purora.demo`, open on **Orders** (filter "To fulfil").
- Firebase console open on **Firestore → `orders`** in a second browser tab.
- Phone: PURORA APK installed, signed in as `customer@purora.demo`, at least one saved address. Push permission allowed.
- Screen-record the phone (Android quick settings → Screen record) and the laptop (macOS: Cmd+Shift+5) at the same time, or put the phone on a scrcpy mirror next to the browser for a single recording.
- Optional: Razorpay test keys configured to show online payment (test card `4111 1111 1111 1111`, UPI `success@razorpay`).

## Script

1. **Open the app** (first launch shows the intro: draw across the screen, the light follows your finger, then the camera pushes into the logo). Say: *"The logo is the original asset; the motion happens around it."*
2. **Shop → open a purifier → tap the photo** (pinch to zoom, swipe down to close) → **Add**.
3. **Cart**: point out *"prices are quoted by the server"* → **Checkout** → address → **Pay online** (Razorpay test) or **Pay on delivery** → place order. The order-confirmed screen plays.
4. **Switch to Command → Orders**: the new order appears at the top **without refreshing** (it flashes lime as it arrives).
5. **Switch to Firestore**: open `orders/<id>`. Show `status: CONFIRMED`, `total`, `lines`, `statusHistory`, and `paymentStatus: PAID` with the `razorpayPaymentId` for online payments.
6. **Command: open the order → "Mark being packed" → then "Mark on the way"** with a tracking number.
7. **Phone: Orders → the order** — the timeline has already moved to *On the way* (and a push notification arrived if FCM is configured).
8. **Firestore**: refresh the document — `status: SHIPPED` and a new `statusHistory` entry.

## Optional extras (30 s each)

- **Dealer:** sign up as a dealer → "Application under review" → approve in Command → Dealers → the phone switches to wholesale pricing live.
- **Care:** Care → Register appliance → Book a service → assign a technician in Command → Service desk.
- **Growth:** Growth Studio → rotate the opportunity cylinder → **Run today's automation** → open the campaign (copy source, guardrail, AI background) → Publishing shows Instagram/WhatsApp status.
- **Integrations:** show the truthful status labels.
