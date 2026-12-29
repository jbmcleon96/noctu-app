import type { TourStep } from "../components/Tour";

export const OWNER_TOUR: TourStep[] = [
  { target: "club-link", title: "Invite people 🔗", text: "This copies your club's link. Text it to guests so they can join." },
  { target: "nav-rewards", title: "Rewards 🎁", text: "Rewards are prizes. Tap here to make one.", tap: true },
  { target: "reward-form", title: "Make a prize", text: "Type a name, like Free Entry. Pick how many points it costs. Press Publish." },
  { target: "nav-scanner", title: "Scanner 📷", text: "This is how you check people in. Tap it.", tap: true },
  { target: "scan-modes", title: "Pick one, then scan", text: "Door or Bar gives points. Redeem gives a prize and takes the points." },
  { target: "nav-members", title: "Members 👥", text: "Everyone who joined your club. Tap it.", tap: true },
  { target: "nav-history", title: "History 🕒", text: "Who got points or prizes, and when. Tap it.", tap: true },
  { target: "nav-settings", title: "Settings ⚙️", text: "Change your club info here. Tap it.", tap: true },
  { target: "nav-overview", title: "Home screen 📊", text: "Tap here to go back.", tap: true },
  { target: "events", title: "Events 🎉", text: "Having a party? Type the name and date here, then add it." },
];

export const MEMBER_TOUR: TourStep[] = [
  { target: "points", title: "Your points ⭐", text: "Come in, get points. Keep earning to win prizes." },
  { target: "qr", title: "Your code 📱", text: "Show this to staff at the door or bar. That's how you get points." },
  { target: "rewards", title: "Prizes 🎁", text: "Have enough points? Show your code and ask for your prize." },
  { target: "nav-events", title: "Events 🎉", text: "See what's happening. Tap it.", tap: true },
  { target: "nav-settings", title: "Settings ⚙️", text: "Your info and help live here. Tap it.", tap: true },
  { target: "nav-home", title: "Home 🏠", text: "Tap here to go back.", tap: true },
  { target: "nav-clubs", title: "Clubs 🏛️", text: "Join more clubs here any time." },
];

export const NEW_MEMBER_TOUR: TourStep[] = [
  { target: "points", title: "Join a club ⭐", text: "You need a club before you can get points." },
  { target: "qr", title: "Your code 📱", text: "Staff scan this to give you points." },
  { target: "nav-clubs", title: "Start here 🏛️", text: "Tap Clubs, pick one, then press Join." },
];
