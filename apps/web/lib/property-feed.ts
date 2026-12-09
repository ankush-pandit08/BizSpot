export const fieldCheckMethods = {
  site_visit: "Site visit",
  owner_confirmation: "Owner confirmation",
  broker_confirmation: "Broker confirmation",
} as const;

const day = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

export function fieldCheckDate(value: string) {
  return day.format(new Date(value + "T00:00:00+05:30"));
}
