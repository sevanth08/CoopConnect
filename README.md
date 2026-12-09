# CoopConnect — P73 Cooperative Gig Services Platform

A React + TypeScript prototype for the P73 cooperative-owned household and community services platform.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Prototype walkthrough

1. **Customer workspace** — browse six service categories, search the sample worker directory, open a worker booking, choose a date/time, and submit a standard or priority request.
2. **Cooperative worker workspace** — switch the workspace selector to Cooperative worker, review incoming jobs, accept a job, mark it complete, and inspect the earnings/welfare view.
3. **Cooperative admin workspace** — switch to Cooperative admin, review the request queue, assign sample workers, inspect workforce profiles and payment allocation, and view a sample demand forecast.
4. **Embedded modality concept** — the admin overview includes a simulated ESP32 cooperative safety node. The button changes the on-screen SOS state for demonstration; no physical ESP32 is connected.

## What is implemented vs simulated

### Implemented in this front-end prototype
- Customer, worker and cooperative-admin workspaces with navigation.
- Search and category filtering across a sample worker directory.
- Booking form with date, time, address and issue fields.
- Booking records update in client-side state during the session.
- Worker job status actions (accept / mark complete).
- Transparent calculation using the example split in the P73 concept sheet: 75% worker, 10% cooperative fund, 15% platform operations.
- Workforce, demand, welfare and payment prototype screens.
- Responsive desktop and mobile layouts.

### Demonstration data / not connected to live services
- Worker names, certifications, ratings, prices, distance and availability are sample records.
- Distance matching is illustrative; live GPS is not connected.
- Demand forecast is an illustrative chart; no trained AI model is connected.
- Booking and job updates are local front-end state; there is no backend database or live worker notification.
- Payments are calculated for display; no payment gateway or bank transfer is connected.
- Welfare / insurance statuses are sample records; no insurer or benefits provider is connected.
- SOS is a UI simulation; no ESP32 hardware is connected.

## Suggested two-modality demonstration

- **Figma Make UI/UX:** use this interactive app to demonstrate the customer → worker → cooperative-admin workflow.
- **ESP32 hardware (separate physical build):** wire a momentary pushbutton to an ESP32 input and an LED/buzzer to represent the cooperative SOS node. For the first demonstration, show the physical button/indicator alongside the app's clearly labelled simulated SOS panel. Do not present the panel as a live hardware connection until an actual serial/network bridge is implemented and tested.

## Notes

This is a prototype, not a production service marketplace. Before real deployment, add authentication, role-based access control, a backend/API, persistent data storage, verified worker onboarding, privacy/security controls, real location matching, payment integration and a tested hardware-to-app communication layer.
