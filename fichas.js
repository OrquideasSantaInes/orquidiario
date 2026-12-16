// =============================================================
// Fichas de cuidado por género (orientación general).
// Cada especie puede variar según su origen y altitud: ajusta las
// fichas a la experiencia del vivero. Puedes agregar géneros nuevos
// copiando el formato de cualquiera.
// =============================================================
window.FICHAS = {
  Cattleya: {
    luz: "Alta, brillante pero filtrada. Hojas verde claro indican buena luz; verde oscuro, falta de luz.",
    temperatura: "Intermedia a cálida, 15 a 30 °C.",
    riego: "Dejar secar el sustrato entre riegos. Menos agua después de florecer.",
    humedad: "50 a 70 % con buena ventilación.",
    sustrato: "Corteza gruesa, carbón o montada en tronco. Drenaje rápido.",
    notas: "Trasplantar cuando arranca el nuevo crecimiento. Cattleya trianae es la flor nacional de Colombia."
  },
  Dendrobium: {
    luz: "Media a alta.",
    temperatura: "Muy variable según el grupo. Los tipo nobile necesitan noches frescas; los tipo phalaenopsis, calor.",
    riego: "Abundante en crecimiento. Los tipo nobile requieren un descanso casi seco para florecer.",
    humedad: "50 a 70 %.",
    sustrato: "Corteza mediana en materas pequeñas, o montados.",
    notas: "Identificar el grupo antes de aplicar el cuidado; el riego en reposo es la principal diferencia."
  },
  Phalaenopsis: {
    luz: "Baja a media. Sin sol directo.",
    temperatura: "Cálida, 18 a 30 °C.",
    riego: "Cuando el sustrato esté casi seco. No dejar agua en el centro de las hojas.",
    humedad: "50 a 80 %.",
    sustrato: "Corteza mediana o musgo sphagnum.",
    notas: "Sin pseudobulbos, por eso no tolera sequías largas. Las raíces plateadas piden agua."
  },
  Oncidium: {
    luz: "Media a alta.",
    temperatura: "Intermedia, 13 a 27 °C. Los de tierra fría (antes Odontoglossum) prefieren fresco.",
    riego: "Regular, sin encharcar. Pseudobulbos arrugados indican falta de agua o raíces dañadas.",
    humedad: "50 a 70 %.",
    sustrato: "Corteza fina a mediana con buen drenaje.",
    notas: "Alianza muy amplia que incluye muchos híbridos intergenéricos."
  },
  Masdevallia: {
    luz: "Baja a media, sombra.",
    temperatura: "Fresca, 10 a 22 °C. Sufre por encima de 26 °C.",
    riego: "Mantener el sustrato siempre húmedo. Agua de buena calidad.",
    humedad: "70 a 90 %.",
    sustrato: "Musgo sphagnum o corteza fina con musgo.",
    notas: "Sin pseudobulbos. Necesita aire en movimiento para evitar hongos."
  },
  Dracula: {
    luz: "Baja, sombra densa.",
    temperatura: "Fresca, 10 a 21 °C. Muy sensible al calor.",
    riego: "Constante, nunca dejar secar.",
    humedad: "80 a 100 %.",
    sustrato: "Musgo sphagnum vivo en canasta abierta.",
    notas: "Las flores salen hacia abajo, por eso van en canastas o cestas de malla."
  },
  Miltoniopsis: {
    luz: "Media a baja.",
    temperatura: "Fresca a intermedia, 12 a 24 °C.",
    riego: "Mantener ligeramente húmedo todo el año.",
    humedad: "60 a 80 %.",
    sustrato: "Corteza fina con musgo.",
    notas: "Hojas que se arrugan en acordeón indican estrés por agua o calor."
  },
  Epidendrum: {
    luz: "Alta.",
    temperatura: "Intermedia a cálida.",
    riego: "Moderado, dejar secar un poco entre riegos.",
    humedad: "50 a 70 %.",
    sustrato: "Corteza, montado o en tierra suelta según la especie.",
    notas: "Género enorme. Muchas especies producen keikis que sirven para propagar."
  },
  Vanda: {
    luz: "Muy alta.",
    temperatura: "Cálida, 18 a 32 °C.",
    riego: "Frecuente; las raíces al aire pueden necesitar riego diario.",
    humedad: "60 a 80 %.",
    sustrato: "Canasta de madera sin sustrato o con trozos grandes de carbón.",
    notas: "Necesita mucha ventilación y fertilización frecuente y suave."
  },
  Paphiopedilum: {
    luz: "Baja a media.",
    temperatura: "Intermedia, 15 a 27 °C.",
    riego: "Mantener ligeramente húmedo, sin encharcar.",
    humedad: "50 a 70 %.",
    sustrato: "Corteza fina con perlita; algunas especies agradecen algo de calcio.",
    notas: "Sin pseudobulbos. No mojar el centro de la roseta."
  },
  Phragmipedium: {
    luz: "Media.",
    temperatura: "Intermedia.",
    riego: "Abundante; tolera estar en un plato con agua. Usar agua con pocas sales.",
    humedad: "60 a 80 %.",
    sustrato: "Corteza fina con musgo.",
    notas: "Puntas de hojas quemadas suelen indicar sales en el agua."
  },
  Maxillaria: {
    luz: "Media.",
    temperatura: "Intermedia, algunas frescas.",
    riego: "Regular.",
    humedad: "50 a 70 %.",
    sustrato: "Corteza o montada.",
    notas: "Género muy variable; muchas especies forman matas grandes."
  },
  Stanhopea: {
    luz: "Media.",
    temperatura: "Intermedia.",
    riego: "Abundante en crecimiento.",
    humedad: "60 a 80 %.",
    sustrato: "Canasta abierta con musgo o fibra.",
    notas: "Las varas florales salen hacia abajo atravesando el sustrato; nunca en matera cerrada."
  },
  Lycaste: {
    luz: "Media.",
    temperatura: "Fresca a intermedia.",
    riego: "Abundante en crecimiento; reducir cuando caen las hojas.",
    humedad: "50 a 70 %.",
    sustrato: "Corteza fina con musgo.",
    notas: "Muchas pierden las hojas antes de florecer. No mojar las hojas nuevas."
  },
  Anguloa: {
    luz: "Media.",
    temperatura: "Fresca a intermedia.",
    riego: "Abundante en crecimiento, más seco en reposo.",
    humedad: "60 a 80 %.",
    sustrato: "Corteza fina con musgo, o mezcla terrestre suelta.",
    notas: "Conocidas como orquídea cuna de Venus. Varias especies son colombianas."
  },
  Pleurothallis: {
    luz: "Baja a media.",
    temperatura: "Fresca a intermedia.",
    riego: "No dejar secar.",
    humedad: "70 a 90 %.",
    sustrato: "Musgo sphagnum, montadas o en canasta pequeña.",
    notas: "Muchas especies son miniaturas."
  },
  Cymbidium: {
    luz: "Alta.",
    temperatura: "Fresca a intermedia; necesita noches frescas para florecer.",
    riego: "Abundante en crecimiento.",
    humedad: "40 a 60 %.",
    sustrato: "Mezcla gruesa de corteza con algo de materia orgánica.",
    notas: "Planta grande y vigorosa; dividir cuando llena la matera."
  },
  Brassavola: {
    luz: "Alta.",
    temperatura: "Cálida.",
    riego: "Dejar secar entre riegos.",
    humedad: "50 a 70 %.",
    sustrato: "Montada o corteza gruesa.",
    notas: "Flores perfumadas de noche."
  },
  Encyclia: {
    luz: "Alta.",
    temperatura: "Intermedia a cálida.",
    riego: "Dejar secar entre riegos.",
    humedad: "50 a 70 %.",
    sustrato: "Corteza gruesa o montada.",
    notas: "Cuidado parecido al de Cattleya."
  },
  Laelia: {
    luz: "Alta.",
    temperatura: "Intermedia.",
    riego: "Dejar secar entre riegos; varias especies piden reposo seco.",
    humedad: "50 a 70 %.",
    sustrato: "Montada o corteza gruesa.",
    notas: "Muy usada en híbridos con Cattleya."
  },
  Sobralia: {
    luz: "Alta.",
    temperatura: "Intermedia a cálida.",
    riego: "Abundante.",
    humedad: "50 a 70 %.",
    sustrato: "Terrestre, mezcla suelta y rica en una matera grande.",
    notas: "Tallos tipo caña; no le gusta que le muevan las raíces."
  },
  Bulbophyllum: {
    luz: "Media.",
    temperatura: "Intermedia a cálida.",
    riego: "Frecuente.",
    humedad: "60 a 80 %.",
    sustrato: "Montada o en canasta poco profunda.",
    notas: "El género más grande de orquídeas; algunas flores tienen olor fuerte."
  },
  Coelogyne: {
    luz: "Media a alta.",
    temperatura: "Fresca a intermedia.",
    riego: "Regular, menos en reposo.",
    humedad: "50 a 70 %.",
    sustrato: "Corteza mediana o canasta.",
    notas: "Varias especies florecen mejor con algo de reposo."
  },
  Vanilla: {
    luz: "Media, sombra parcial.",
    temperatura: "Cálida, 20 a 32 °C.",
    riego: "Regular.",
    humedad: "60 a 80 %.",
    sustrato: "Suelo suelto con mucha materia orgánica y un tutor para trepar.",
    notas: "Trepadora. La polinización comercial se hace a mano."
  }
};

// Géneros de híbridos y nombres antiguos que comparten ficha
window.ALIAS_GENEROS = {
  Rhyncholaeliocattleya: "Cattleya", Brassolaeliocattleya: "Cattleya",
  Laeliocattleya: "Cattleya", Brassocattleya: "Cattleya",
  Sophrolaeliocattleya: "Cattleya", Potinara: "Cattleya",
  Guarianthe: "Cattleya", Rhyncholaelia: "Cattleya", Rlc: "Cattleya",
  Blc: "Cattleya", Lc: "Cattleya", Bc: "Cattleya", Slc: "Cattleya", Pot: "Cattleya",
  Odontoglossum: "Oncidium", Oncidesa: "Oncidium", Odontocidium: "Oncidium",
  Wilsonara: "Oncidium", Beallara: "Oncidium", Burrageara: "Oncidium",
  Zelenkoara: "Oncidium", Tolumnia: "Oncidium", Brassia: "Oncidium",
  Miltassia: "Oncidium", Cuitlauzina: "Oncidium", Onc: "Oncidium", Odm: "Oncidium",
  Doritaenopsis: "Phalaenopsis", Doritis: "Phalaenopsis", Phal: "Phalaenopsis",
  Ascocenda: "Vanda", Ascocentrum: "Vanda", Papilionanda: "Vanda",
  Den: "Dendrobium", Masd: "Masdevallia", Paph: "Paphiopedilum",
  Phrag: "Phragmipedium", Cym: "Cymbidium", Epi: "Epidendrum",
  Specklinia: "Pleurothallis", Stelis: "Pleurothallis", Lepanthes: "Pleurothallis",
  Restrepia: "Pleurothallis", Acianthera: "Pleurothallis",
  Prosthechea: "Encyclia"
};
