// =============================================================
// Configuración del Orquidario
// Este es el ÚNICO archivo que hay que cambiar.
// =============================================================
window.CONFIG = {
  // Nombre que aparece arriba en la app
  NOMBRE_VIVERO: "Orquídeas Santa Inés",

  // De Supabase > Project Settings > Data API (Project URL)
  SUPABASE_URL: "https://zdvmvepkyshxocntrhee.supabase.co",

  // De Supabase > Project Settings > API Keys.
  // Usa la llave "publishable" (empieza por sb_publishable_) o la "anon".
  // NUNCA pongas aquí la llave "secret" ni la "service_role".
  SUPABASE_KEY: "sb_publishable_ic9e_blfHGtUi5neeyWB_g_QEF2VY0g",

  // Moneda para precios
  MONEDA: "COP",

  // Si es true, el QR de cada etiqueta lleva el enlace directo al lote,
  // así se puede escanear con la cámara normal del celular.
  QR_CON_ENLACE: true
};
