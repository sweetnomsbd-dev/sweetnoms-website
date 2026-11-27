// Sweetnoms site settings. This is the only file you need to edit to go live.
window.SWEETNOMS_CONFIG = {
  // From Supabase > Project Settings > API. Leave empty to run in demo mode
  // (data is kept in this browser only, handy for trying the site out).
  // The anon key is meant to be public; the database rules in schema.sql protect your data.
  supabaseUrl: "https://yduibthobjcseppobebq.supabase.co",
  supabaseAnonKey: "sb_publishable_SmIfEmQbxdhJ_yYioWWLIQ_tnWDxBJC",

  shop: {
    name: "SweetNoms.bd",
    tagline: "Homemade desserts, delivered across Bangladesh",
    phone: "01XXXXXXXXX",            // shown on the site for customers to call
    whatsapp: "8801XXXXXXXXX",       // country code + number, no plus sign, or "" to hide
    email: "",
    address: "Dhaka, Bangladesh",
    instagram: "https://www.instagram.com/sweetnoms.bd/",
    facebook: ""
  },

  // Starting delivery fees only. Change them any time in the admin page (Settings tab).
  delivery: { insideDhaka: 70, outsideDhaka: 130 },

  // Live Instagram feed. Instagram has no free key-less API, so we use a free widget service.
  // Pick ONE:
  //  - Behold (behold.so, free plan): connect @sweetnoms.bd, create a feed, copy its Feed ID.
  //      instagramFeed: { provider: "behold", id: "YOUR_FEED_ID" }
  //  - LightWidget (lightwidget.com, free): connect the account, copy the widget id from the embed code
  //      (the part in https://cdn.lightwidget.com/widgets/<id>.html).
  //      instagramFeed: { provider: "lightwidget", id: "YOUR_WIDGET_ID" }
  // Leave provider "" to show a "Follow us on Instagram" card instead.
  instagramFeed: { provider: "", id: "" }
};
