export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "RESEND_API_KEY not configured" });
  }

  const { time, place, custom, summary } = req.body || {};
  const text =
    summary ||
    `Zuha said YES to tomorrow's date!\nTime: ${time || ""}\nPlace: ${place || ""}${custom ? `\nNote: ${custom}` : ""}`;

  try {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Constellation of Us <onboarding@resend.dev>",
        to: ["abdullahxdrashid.10@gmail.com"],
        subject: "Zuha said YES to tomorrow's date! ♡",
        text,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      return res.status(resp.status).json({ error: errText });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to send email" });
  }
}
