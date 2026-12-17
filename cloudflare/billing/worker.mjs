const easternHour = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "2-digit",
  hourCycle: "h23",
});

const billingWorker = {
  async scheduled(event, env) {
    if (env.BILLING_ENABLED !== "true") return;

    // Cloudflare schedules in UTC. Of the two candidate hours, only one is 6 am Eastern.
    const time = event.scheduledTime;
    if (!Number.isFinite(time)) throw new Error("Missing scheduled time");
    if (new Date(time).getUTCMinutes() !== 0 || easternHour.format(time) !== "06") return;

    const secret = env.CRON_SECRET;
    if (typeof secret !== "string" || secret.trim().length < 32 || !env.STOREFRONT?.fetch) {
      throw new Error("Incomplete billing worker configuration");
    }

    // Use only the private service binding. Never follow redirects carrying a credential.
    const request = new Request("https://pureflow.internal/api/billing/run", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      redirect: "manual",
    });
    const response = await env.STOREFRONT.fetch(request);
    if (response.status !== 200) throw new Error(`Billing returned HTTP ${response.status}`);
    const result = await response.json().catch(() => null);
    for (const key of ["paid", "failed", "waiting", "skipped", "flagged"]) {
      if (!Number.isSafeInteger(result?.[key]) || result[key] < 0) throw new Error("Invalid billing summary");
    }
  },
};

export default billingWorker;
