/// <reference path="../pb_data/types.d.ts" />
// L'appli s'appelle désormais AGP Motivation (nom utilisé dans les e-mails).
migrate((app) => {
  const s = app.settings();
  if (s.meta.appName === "Spot") {
    unmarshal({ meta: { appName: "AGP Motivation" } }, s);
    app.save(s);
  }
});
