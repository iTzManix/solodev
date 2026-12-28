package com.solodev.app.feature.nutrition

import java.text.Normalizer

object CommonFoodsCatalog {

  private fun item(
    id: String,
    name: String,
    category: String,
    kcal: Double,
    p: Double,
    c: Double,
    f: Double,
    isClean: Boolean,
    servingLabel: String? = null,
    servingGrams: Double? = null,
    extraTags: String = "",
  ): NormalizedFoodCandidate {
    val servings = if (servingLabel != null && servingGrams != null) {
      listOf(NormalizedServing(label = servingLabel, grams = servingGrams, isDefault = true))
    } else {
      listOf(NormalizedServing(label = "100 g", grams = 100.0, isDefault = true))
    }
    return NormalizedFoodCandidate(
      externalSource = "local_catalog",
      externalId = "bol_$id",
      name = name,
      nameEs = name,
      brand = extraTags,
      category = category,
      kcal100g = kcal,
      protein100g = p,
      carbs100g = c,
      fat100g = f,
      isClean = isClean,
      servings = servings,
    )
  }

  val items: List<NormalizedFoodCandidate> = listOf(
    // --- Platos bolivianos y populares ---
    item("aji_lenteja", "Ají de lenteja", "Plato típico", 138.0, 7.6, 18.8, 3.4, true, "1 plato (350g)", 350.0, "aji lenteja lentejas Bolivia almuerzo guiso"),
    item("aji_fideo", "Ají de fideo", "Plato típico", 165.0, 6.5, 22.0, 5.4, false, "1 plato (360g)", 360.0, "aji fideo Bolivia almuerzo carne papa"),
    item("aji_arveja", "Ají de arveja", "Plato típico", 132.0, 6.2, 17.5, 3.8, true, "1 plato (350g)", 350.0, "aji arveja Bolivia almuerzo guiso"),
    item("picante_pollo", "Picante de pollo", "Plato típico", 178.0, 13.5, 16.0, 6.8, true, "1 plato (420g)", 420.0, "picante pollo Bolivia almuerzo chuno arroz"),
    item("sopa_pollo", "Sopa de pollo", "Plato típico", 72.0, 6.5, 6.8, 2.1, true, "1 plato (350g)", 350.0, "sopa caldo pollo verduras almuerzo"),
    item("sopa_verduras", "Sopa de verduras", "Plato típico", 45.0, 1.8, 7.5, 0.9, true, "1 plato (350g)", 350.0, "sopa verduras vegetales almuerzo"),
    item("pique_macho", "Pique macho", "Plato típico", 205.0, 11.5, 16.0, 10.5, false, "1 plato mediano (450g)", 450.0, "Cochabamba Bolivia carne papas salchicha"),
    item("silpancho", "Silpancho", "Plato típico", 215.0, 11.0, 21.0, 9.8, false, "1 plato (420g)", 420.0, "Cochabamba Bolivia arroz papa carne huevo"),
    item("saltena_carne", "Salteña de carne", "Plato típico", 268.0, 10.2, 31.0, 11.4, false, "1 unidad (130g)", 130.0, "Bolivia empanada jigote"),
    item("saltena_pollo", "Salteña de pollo", "Plato típico", 252.0, 10.8, 30.5, 9.5, false, "1 unidad (130g)", 130.0, "Bolivia empanada jigote"),
    item("majadito", "Majadito de charque o pollo", "Plato típico", 185.0, 9.2, 24.0, 5.8, false, "1 plato (380g)", 380.0, "Santa Cruz Bolivia arroz platano huevo"),
    item("saice", "Saice tarijeño", "Plato típico", 162.0, 8.8, 18.5, 5.7, true, "1 plato (380g)", 380.0, "Tarija Bolivia guiso carne papa"),
    item("sopa_mani", "Sopa de maní", "Plato típico", 132.0, 5.5, 11.5, 7.2, true, "1 plato (350g)", 350.0, "Bolivia sopa mani pollo"),
    item("pollo_broaster", "Pollo a la broaster con papas", "Comida rápida", 248.0, 14.0, 21.0, 12.0, false, "1 presa + papas (320g)", 320.0, "frito pollo papas fritas"),
    item("lomo_montado", "Lomo montado", "Plato típico", 198.0, 13.0, 17.0, 8.8, false, "1 plato (400g)", 400.0, "Bolivia bife huevo arroz papa"),
    item("milanesa_pollo", "Milanesa de pollo", "Plato", 218.0, 18.5, 14.0, 9.8, false, "1 unidad (180g)", 180.0, "empanizada frita"),
    item("milanesa_res", "Milanesa de res", "Plato", 232.0, 19.0, 13.0, 11.5, false, "1 unidad (180g)", 180.0, "carne empanizada"),
    item("chicharron_cerdo", "Chicharrón de cerdo", "Plato típico", 295.0, 21.0, 9.5, 19.2, false, "1 porción (250g)", 250.0, "Bolivia cerdo mote"),
    item("choripan", "Choripán", "Comida rápida", 285.0, 11.0, 25.0, 15.5, false, "1 unidad (180g)", 180.0, "chorizo pan"),
    item("tucumana", "Tucumana", "Plato típico", 290.0, 9.5, 32.0, 13.5, false, "1 unidad (140g)", 140.0, "Bolivia empanada frita"),
    item("empanada_queso", "Empanada de queso", "Snack", 310.0, 9.8, 33.0, 15.0, false, "1 unidad (95g)", 95.0, "pastel horno"),
    item("cunape", "Cuñapé", "Snack", 335.0, 10.5, 39.0, 15.2, false, "1 unidad (40g)", 40.0, "Bolivia queso yuca"),
    item("api_pastel", "Api con pastel", "Desayuno", 148.0, 2.8, 25.5, 3.8, false, "1 vaso + pastel (350g)", 350.0, "Bolivia maiz morado"),
    item("hamburguesa", "Hamburguesa completa", "Comida rápida", 252.0, 13.5, 24.0, 11.2, false, "1 unidad (260g)", 260.0, "carne pan queso"),
    item("pizza_mozzarella", "Pizza mozzarella", "Comida rápida", 266.0, 11.0, 33.0, 9.8, false, "1 porción (120g)", 120.0, "queso masa"),
    item("tacos_carne", "Tacos de carne", "Plato", 226.0, 12.0, 21.0, 10.2, false, "2 unidades (180g)", 180.0, "tortilla res"),

    // --- Ingredientes sueltos: Papas, tubérculos y carbohidratos ---
    item("papas_fritas", "Papas fritas", "Guarnición", 312.0, 3.4, 41.4, 14.7, false, "1 porción (150g)", 150.0, "patatas fritas french fries"),
    item("papa_cocida", "Papa cocida / hervida", "Carbohidrato", 87.0, 1.9, 20.1, 0.1, true, "1 papa mediana (150g)", 150.0, "patata hervida sin piel"),
    item("papa_horno", "Papa al horno", "Carbohidrato", 93.0, 2.5, 21.2, 0.1, true, "1 papa mediana (160g)", 160.0, "patata asada"),
    item("arroz_blanco", "Arroz blanco cocido", "Carbohidrato", 130.0, 2.7, 28.2, 0.3, true, "1 taza cocida (160g)", 160.0, "grano blanco"),
    item("arroz_integral", "Arroz integral cocido", "Carbohidrato", 112.0, 2.6, 23.5, 0.9, true, "1 taza cocida (160g)", 160.0, "integral fibra"),
    item("fideo_cocido", "Fideo / pasta cocida", "Carbohidrato", 158.0, 5.8, 30.9, 0.9, true, "1 taza cocida (140g)", 140.0, "tallarin spaghetti"),
    item("quinua_cocida", "Quinua cocida", "Carbohidrato", 120.0, 4.4, 21.3, 1.9, true, "1 taza cocida (185g)", 185.0, "quinoa Bolivia"),
    item("lentejas_cocidas", "Lentejas cocidas", "Legumbre", 116.0, 9.0, 20.1, 0.4, true, "1 taza (190g)", 190.0, "proteina vegetal"),
    item("frijol_cocido", "Poroto / frijol cocido", "Legumbre", 127.0, 8.7, 22.8, 0.5, true, "1 taza (175g)", 175.0, "frejol haba"),
    item("yuca_cocida", "Yuca cocida", "Carbohidrato", 160.0, 1.4, 38.1, 0.3, true, "1 porción (150g)", 150.0, "mandioca"),
    item("yuca_frita", "Yuca frita", "Guarnición", 332.0, 1.5, 42.0, 17.5, false, "1 porción (120g)", 120.0, "mandioca frita"),
    item("camote_cocido", "Camote cocido / al horno", "Carbohidrato", 90.0, 2.0, 20.7, 0.2, true, "1 mediano (150g)", 150.0, "batata"),
    item("choclo_cocido", "Choclo / maíz cocido", "Carbohidrato", 96.0, 3.4, 21.0, 1.5, true, "1 mazorca (140g)", 140.0, "elote maiz"),
    item("avena", "Avena en hojuelas", "Cereal", 379.0, 13.2, 67.7, 6.5, true, "1 porción (50g)", 50.0, "ojuelas desayuno"),
    item("pan_marraqueta", "Pan marraqueta", "Pan", 272.0, 8.8, 55.2, 1.4, false, "1 unidad (70g)", 70.0, "marraqueta Bolivia pan blanco La Paz batido"),
    item("pan_sarnita", "Pan sarnita", "Pan", 305.0, 8.6, 51.0, 7.2, false, "1 unidad (65g)", 65.0, "sarnita Bolivia La Paz queso manteca"),
    item("pan_cauca", "Pan cauca", "Pan", 318.0, 8.4, 52.5, 8.1, false, "1 unidad (60g)", 60.0, "cauca Bolivia La Paz"),
    item("pan_molde_blanco", "Pan de molde blanco", "Pan", 265.0, 9.0, 49.0, 3.2, false, "2 rebanadas (55g)", 55.0, "pan blanco lactal sandwich"),
    item("tostada", "Tostada de pan", "Pan", 313.0, 10.5, 58.0, 3.9, false, "1 rebanada (25g)", 25.0, "tostada pan tostado desayuno"),
    item("pan_integral", "Pan integral molde", "Pan", 247.0, 12.5, 41.3, 3.4, true, "2 rebanadas (60g)", 60.0, "tostada"),
    item("tortilla_trigo", "Tortilla de trigo", "Pan", 304.0, 8.0, 50.5, 7.6, false, "1 unidad (45g)", 45.0, "rap wrap"),
    item("sandwich_huevo", "Sándwich de huevo", "Desayuno", 215.0, 10.5, 24.5, 8.2, false, "1 unidad (140g)", 140.0, "sandwich pan huevo marraqueta desayuno Bolivia"),
    item("sandwich_queso", "Sándwich de queso", "Desayuno", 280.0, 12.5, 36.0, 9.2, false, "1 unidad (110g)", 110.0, "sandwich pan queso marraqueta desayuno Bolivia"),
    item("bunuelo", "Buñuelo", "Desayuno", 330.0, 6.2, 44.0, 14.5, false, "1 unidad (60g)", 60.0, "bunuelo Bolivia desayuno api miel"),
    item("api_morado", "Api morado", "Desayuno", 86.0, 0.9, 20.5, 0.2, false, "1 taza (280g)", 280.0, "api maiz morado Bolivia desayuno"),
    item("pastel_queso", "Pastel de queso boliviano", "Desayuno", 325.0, 8.5, 34.0, 17.5, false, "1 unidad (95g)", 95.0, "pastel frito queso Bolivia api"),
    item("mantequilla", "Mantequilla", "Grasa", 717.0, 0.9, 0.1, 81.1, false, "1 cda (10g)", 10.0, "manteca untar pan desayuno"),
    item("mermelada", "Mermelada de fruta", "Endulzante", 250.0, 0.4, 65.0, 0.1, false, "1 cda (20g)", 20.0, "mermelada dulce pan desayuno"),
    item("miel_abeja", "Miel de abeja", "Endulzante", 304.0, 0.3, 82.4, 0.0, true, "1 cda (20g)", 20.0, "miel natural"),
    item("azucar", "Azúcar", "Endulzante", 387.0, 0.0, 100.0, 0.0, false, "1 cdta (5g)", 5.0, "azucar blanca morena cafe te"),
    item("jamon_pavo", "Jamón de cerdo o pavo", "Proteína", 120.0, 17.5, 1.5, 4.5, false, "1 tajada (25g)", 25.0, "jamon fiambre sandwich desayuno"),
    item("mortadela", "Mortadela", "Proteína", 311.0, 14.0, 3.1, 25.4, false, "1 tajada (25g)", 25.0, "mortadela fiambre embutido pan"),
    item("salchicha", "Salchicha / vienesa", "Proteína", 278.0, 11.8, 2.5, 24.5, false, "1 unidad (50g)", 50.0, "salchicha vienesa hot dog"),
    item("chairo_paceno", "Chairo paceño", "Plato típico", 108.0, 5.4, 13.5, 3.4, true, "1 plato (380g)", 380.0, "chairo La Paz Bolivia sopa chuno"),
    item("fricase_paceno", "Fricasé paceño", "Plato típico", 175.0, 11.8, 13.0, 8.5, false, "1 plato (420g)", 420.0, "fricase La Paz Bolivia cerdo mote"),
    item("sandwich_chola", "Sándwich de chola", "Plato típico", 245.0, 13.5, 24.0, 10.5, false, "1 unidad (260g)", 260.0, "sandwich chola La Paz cerdo marraqueta"),
    item("trancapecho", "Trancapecho", "Plato típico", 238.0, 11.2, 25.0, 10.4, false, "1 unidad (420g)", 420.0, "trancapecho Cochabamba Bolivia pan"),
    item("relleno_papa", "Relleno de papa", "Plato típico", 210.0, 7.5, 22.0, 10.2, false, "1 unidad (180g)", 180.0, "relleno papa Bolivia frito"),
    item("huminta", "Huminta a la olla o al horno", "Plato típico", 215.0, 5.5, 28.0, 8.8, true, "1 unidad (140g)", 140.0, "huminta choclo queso Bolivia"),

    // --- Proteínas ---
    item("carne_molida", "Carne molida de res (cocida)", "Proteína", 250.0, 25.5, 0.0, 15.8, true, "1 porción (150g)", 150.0, "picada vacuno"),
    item("carne_molida_magra", "Carne molida magra 90/10", "Proteína", 176.0, 26.2, 0.0, 7.5, true, "1 porción (150g)", 150.0, "res picada fitness"),
    item("bife_res", "Bife / carne de res magra", "Proteína", 190.0, 27.5, 0.0, 8.5, true, "1 filete (180g)", 180.0, "lomo res vacuno"),
    item("pechuga_pollo", "Pechuga de pollo a la plancha", "Proteína", 165.0, 31.0, 0.0, 3.6, true, "1 filete (150g)", 150.0, "pollo magro"),
    item("muslo_pollo", "Muslo de pollo cocido", "Proteína", 209.0, 25.9, 0.0, 10.9, true, "1 presa (140g)", 140.0, "contramuslo"),
    item("lomo_cerdo", "Lomo de cerdo magro", "Proteína", 143.0, 26.2, 0.0, 3.5, true, "1 filete (150g)", 150.0, "chancho"),
    item("atun_agua", "Atún en lata al agua", "Proteína", 116.0, 25.5, 0.0, 0.8, true, "1 lata escurrida (120g)", 120.0, "pescado"),
    item("sardina", "Sardina en lata", "Proteína", 208.0, 24.6, 0.0, 11.5, true, "1 lata (90g)", 90.0, "pescado omega"),
    item("huevo_cocido", "Huevo entero cocido", "Proteína", 155.0, 12.6, 1.1, 10.6, true, "1 huevo grande (50g)", 50.0, "duro"),
    item("huevo_frito", "Huevo frito / revuelto", "Proteína", 196.0, 13.6, 0.8, 15.0, true, "1 huevo grande (50g)", 50.0, "sarten"),
    item("clara_huevo", "Clara de huevo", "Proteína", 52.0, 10.9, 0.7, 0.2, true, "3 claras (100g)", 100.0, "proteina"),
    item("whey_protein", "Proteína whey en polvo", "Suplemento", 400.0, 80.0, 8.0, 5.0, true, "1 scoop (30g)", 30.0, "batido"),

    // --- Lácteos y grasas saludables ---
    item("queso_criollo", "Queso criollo boliviano", "Lácteo", 295.0, 19.0, 2.5, 23.0, true, "1 tajada (40g)", 40.0, "fresco"),
    item("queso_mozzarella", "Queso mozzarella", "Lácteo", 280.0, 22.0, 2.2, 20.0, true, "1 tajada (30g)", 30.0, "pizza"),
    item("leche_entera", "Leche entera", "Lácteo", 61.0, 3.2, 4.8, 3.3, true, "1 vaso (250g)", 250.0, "bebida"),
    item("leche_descremada", "Leche descremada", "Lácteo", 34.0, 3.4, 5.0, 0.1, true, "1 vaso (250g)", 250.0, "light"),
    item("yogur_griego", "Yogur griego natural", "Lácteo", 73.0, 10.0, 3.9, 1.9, true, "1 envase (170g)", 170.0, "proteina"),
    item("palta", "Palta / aguacate", "Grasa", 160.0, 2.0, 8.5, 14.7, true, "1/2 palta (75g)", 75.0, "aguacate"),
    item("mantequilla_mani", "Mantequilla de maní", "Grasa", 588.0, 25.0, 20.0, 50.0, true, "1 cda (16g)", 16.0, "crema cacahuate"),
    item("mani_tostado", "Maní tostado", "Grasa", 585.0, 23.7, 21.5, 49.7, true, "1 puñado (30g)", 30.0, "cacahuate"),
    item("almendras", "Almendras", "Grasa", 579.0, 21.2, 21.6, 49.9, true, "1 puñado (30g)", 30.0, "frutos secos"),
    item("aceite_oliva", "Aceite de oliva", "Grasa", 884.0, 0.0, 0.0, 100.0, true, "1 cda (14g)", 14.0, "extra virgen"),

    // --- Frutas, verduras y bebidas ---
    item("platano", "Plátano / banana", "Fruta", 89.0, 1.1, 22.8, 0.3, true, "1 unidad (120g)", 120.0, "guineo"),
    item("platano_frito", "Plátano frito", "Guarnición", 215.0, 1.3, 31.0, 10.5, false, "1 porción (100g)", 100.0, "maduro tajadas"),
    item("manzana", "Manzana", "Fruta", 52.0, 0.3, 13.8, 0.2, true, "1 unidad (150g)", 150.0, "fruta"),
    item("naranja", "Naranja", "Fruta", 47.0, 0.9, 11.8, 0.1, true, "1 unidad (140g)", 140.0, "citrico"),
    item("papaya", "Papaya", "Fruta", 43.0, 0.5, 10.8, 0.3, true, "1 taza (145g)", 145.0, "fruta"),
    item("pina", "Piña", "Fruta", 50.0, 0.5, 13.1, 0.1, true, "1 taza (165g)", 165.0, "anana"),
    item("frutilla", "Frutilla / fresa", "Fruta", 32.0, 0.7, 7.7, 0.3, true, "1 taza (150g)", 150.0, "berries"),
    item("tomate", "Tomate", "Verdura", 18.0, 0.9, 3.9, 0.2, true, "1 mediano (120g)", 120.0, "ensalada"),
    item("cebolla", "Cebolla", "Verdura", 40.0, 1.1, 9.3, 0.1, true, "100 g", 100.0, "ensalada"),
    item("lechuga", "Lechuga", "Verdura", 15.0, 1.4, 2.9, 0.2, true, "1 taza (50g)", 50.0, "ensalada"),
    item("brocoli", "Brócoli cocido", "Verdura", 35.0, 2.4, 7.2, 0.4, true, "1 taza (150g)", 150.0, "vegetal"),
    item("zanahoria", "Zanahoria", "Verdura", 41.0, 0.9, 9.6, 0.2, true, "1 mediana (75g)", 75.0, "ensalada"),
    item("pepino", "Pepino", "Verdura", 15.0, 0.7, 3.6, 0.1, true, "100 g", 100.0, "ensalada"),
    item("ensalada_mixta", "Ensalada mixta (sin aderezo)", "Verdura", 24.0, 1.2, 4.8, 0.2, true, "1 bowl (150g)", 150.0, "tomate lechuga cebolla"),
    item("cafe_negro", "Café negro sin azúcar", "Bebida", 2.0, 0.3, 0.0, 0.0, true, "1 taza (240g)", 240.0, "cafe americano tinto desayuno"),
    item("cafe_leche", "Café con leche", "Bebida", 38.0, 1.8, 3.2, 1.8, true, "1 taza (240g)", 240.0, "desayuno latte cortado"),
    item("te_sin_azucar", "Té / mate sin azúcar", "Bebida", 1.0, 0.0, 0.2, 0.0, true, "1 taza (240g)", 240.0, "te mate coca manzanilla infusion"),
    item("te_con_azucar", "Té / mate con azúcar", "Bebida", 18.0, 0.0, 4.5, 0.0, false, "1 taza (240g)", 240.0, "te mate azucar desayuno"),
    item("chocolate_caliente", "Chocolate caliente con leche", "Bebida", 77.0, 3.2, 10.7, 2.3, false, "1 taza (240g)", 240.0, "cocoa toddy leche desayuno"),
    item("jugo_naranja", "Jugo de naranja natural", "Bebida", 45.0, 0.7, 10.4, 0.2, true, "1 vaso (250g)", 250.0, "zumo"),
    item("licuado_papaya", "Jugo / licuado de papaya", "Bebida", 48.0, 0.6, 11.8, 0.2, true, "1 vaso (300g)", 300.0, "papaya batido desayuno"),
    item("licuado_platano_leche", "Licuado de plátano con leche", "Bebida", 86.0, 2.6, 14.5, 2.1, true, "1 vaso (300g)", 300.0, "banana platano batido leche"),
    item("yogur_natural", "Yogur natural", "Lácteo", 61.0, 3.5, 4.7, 3.3, true, "1 vaso (170g)", 170.0, "yogurt desayuno snack"),
    item("queso_crema", "Queso crema", "Lácteo", 342.0, 6.2, 4.1, 34.4, false, "1 cda (15g)", 15.0, "untable pan"),
    item("agua", "Agua", "Bebida", 0.0, 0.0, 0.0, 0.0, true, "1 vaso (250g)", 250.0, "agua natural mineral"),
  )

  private fun normalizeText(input: String): String {
    val decomposed = Normalizer.normalize(input, Normalizer.Form.NFD)
    return decomposed
      .replace(Regex("[\\u0300-\\u036f]"), "")
      .lowercase()
      .trim()
  }

  fun search(query: String, limit: Int = 15): List<NormalizedFoodCandidate> {
    val clean = normalizeText(query)
    if (clean.isEmpty()) return emptyList()
    val tokens = clean.split(Regex("\\s+")).filter { it.isNotBlank() }

    return items
      .mapNotNull { candidate ->
        val haystack = normalizeText("${candidate.name} ${candidate.category} ${candidate.brand}")
        val allMatch = tokens.all { token -> haystack.contains(token) }
        if (!allMatch) return@mapNotNull null

        val normName = normalizeText(candidate.name)
        val score = when {
          normName == clean -> 0
          normName.startsWith(clean) -> 1
          normName.contains(clean) -> 2
          else -> 3
        }
        candidate to score
      }
      .sortedBy { it.second }
      .take(limit)
      .map { it.first }
  }
}
