"""Who sounds like what. Voices Kokoro's author grades C or better carry the main characters; the others lend colour or keep two people apart. Each person is their own mix of Kokoro's voices, with their own pace, pitch and melody. No real person is imitated."""
def v(sex, accent, rate, pitch, swing, **mix): return dict(sex=sex, accent=accent, rate=rate, pitch=pitch, range=swing, mix=mix)
CAST = {
  "you":    v("m", "a", 1.00,  0.0, 1.00, am_michael=1),                        # the newcomer: level, a little tired
  "odile":  v("f", "a",  .98,  0.0, 1.05, af_heart=1),                          # café owner: warm, motherly
  "bram":   v("m", "a",  .97, -1.6, 1.00, am_fenrir=1),                             # mechanic: deep, easy-going
  "wick":   v("m", "b",  .85, -2.2, 1.12, bm_fable=.4, bm_lewis=.35, am_fenrir=.25),            # old lamplighter: slow, mature
  "mercy":  v("f", "a",  .90, -0.8,  .95, af_kore=.8, af_heart=.2),             # chaplain: calm, low
  "osei":   v("m", "b",  .97,  0.0,  .92, bm_george=1),                         # doctor: precise
  "vane":   v("f", "b",  .96, -0.4, 1.00, bf_isabella=1),                       # shipping heir: cool, upper class
  "pell":   v("m", "a", 1.08,  2.2, 1.30, am_puck=1),                           # fishmonger: loud, never stops
  "crane":  v("m", "b",  .93, -1.8,  .90, bm_george=.35, bm_daniel=.35, am_michael=.3),          # harbourmaster: stern
  "dov":    v("m", "a",  .95, -2.6,  .86, am_michael=.35, am_onyx=.35, am_fenrir=.3),            # foreman: gruff, few words
  "sable":  v("f", "a",  .92, -0.9, 1.00, af_bella=.55, af_nicole=.45),         # insurance agent: smooth, half a whisper
  "juno":   v("f", "a", 1.06,  0.4, 1.15, af_bella=1),                          # reporter: quick, curious
  "nell":   v("f", "a",  .94,  0.6, 1.10, af_aoede=1),                          # flower seller: soft, gentle
  "tansy":  v("f", "b", 1.05,  2.0, 1.22, bf_lily=.45, bf_emma=.3, af_bella=.25),            # baker: bright, breathless
  "rook":   v("m", "a",  .90, -1.0,  .82, am_echo=.7, am_onyx=.3),            # odd-job man: low, careful
  "lark":   v("m", "a", 1.08,  2.4, 1.22, am_puck=.35, am_liam=.45, am_michael=.2),                           # student: young, eager
  "hesper": v("f", "b",  .82, -1.2, 1.36, bf_emma=.35, bf_alice=.5, bf_isabella=.15),           # old widow: slow, sharp
  "ivo":    v("m", "a",  .92,  0.9,  .92, am_michael=.5, am_eric=.35, am_puck=.15),           # deckhand: shaken, hesitant
  "marlo":  v("m", "b",  .97,  0.8, 1.30, bm_fable=1),                          # tailor: theatrical
  "w1":     v("f", "a",  .99, -2.0,  .84, af_sarah=1),                          # senior warden: hard, official
  "w2":     v("m", "a", 1.00,  0.5, 1.05, am_eric=.5, am_onyx=.5),         # warden: tired, decent
  "w3":     v("f", "a",  .95, -1.2,  .95, af_kore=.35, af_river=.35, af_nova=.3),             # warden: serious
  "w4":     v("m", "b",  .88, -0.6,  .95, bm_george=.4, bm_lewis=.35, bm_fable=.25),           # warden: old hand
  "teller": v("f", "b",  .93, -0.3, 1.00, bf_emma=1),                           # the storyteller of the opening and the end
  "crier":  v("m", "a", 1.06,  1.5, 1.25, af_sky=.7, am_puck=.3),               # the boy who sells the Bell
  "s1":     v("m", "a", 1.02, -2.2, 1.10, am_fenrir=.5, am_adam=.3, am_puck=.2),            # drivers passing through
  "s2":     v("f", "a", 1.04,  0.0, 1.10, af_alloy=1),
  "s3":     v("m", "b",  .96, -1.6, 1.05, bm_daniel=.6, bm_lewis=.4),               # more drivers, and people in the street
  "s4":     v("f", "a",  .98,  1.2, 1.05, af_nicole=.5, af_sarah=.5),
  "keep":   v("m", "a",  .92, -2.4, 1.00, am_santa=.6, am_echo=.4),            # the Drowned Bell's landlord: gruff, unhurried
  # The staff of the east districts.
  "dot":    v("f", "a",  .96, -1.0, 1.15, af_bella=.6, af_heart=.4),             # the diner: warm, has seen it all
  "gus":    v("m", "a", 1.02, -0.6, 1.10, am_fenrir=.5, am_puck=.5),            # the grocer: cheerful
  "vera":   v("f", "b",  .92, -0.8,  .95, bf_emma=.8, bf_isabella=.2),          # the hotel: polished
  "leo":    v("m", "a",  .90, -1.0,  .95, am_michael=.5, am_echo=.3, am_liam=.2),   # the pianist at the Grand: low, easy, amused
  "sal":    v("m", "a", 1.06,  0.8, 1.25, am_michael=.4, am_puck=.6),           # the outfitter and barber: quick, fond of talking
  "nico":   v("m", "a",  .98, -1.4, 1.20, am_onyx=.5, am_fenrir=.5),            # the fish restaurant: big and proud
  "iris":   v("f", "b",  .95, -0.2, 1.00, bf_alice=.5, bf_emma=.5),            # the chemist: brisk, dry, kind underneath
  "ned":    v("m", "a", 1.05,  1.2, 1.25, am_eric=.5, am_liam=.5),              # the electrical shop: keen, a little nervous
  "pip":    v("f", "a", 1.02,  1.6, 1.05, af_nova=.5, af_sky=.5),               # the petrol station till: young, bored, friendly
  "teddy":  v("m", "b", 1.04,  1.6, 1.15, bm_daniel=.45, am_liam=.35, bm_fable=.2),      # the SHOP's apprentice: young, eager to please
  "orla":   v("f", "b",  .97, -0.6, 1.08, bf_emma=.45, bf_lily=.25, af_heart=.3),            # the clinic's nurse: brisk and warm
}
# Names Kokoro would guess wrongly, in its own phonetic letters: [American, British].
NAMES = {
  "Odile": ["Odˈil", "Qdˈiːl"], "Marchetti": ["mɑɹkˈɛTi", "mɑːkˈɛti"], "Okafor": ["ˈOkəfɔɹ", "ˈQkəfɔː"], "Adeyemi": ["ˌɑdəjˈɛmi", "ˌadəjˈɛmi"], "Osei": ["OsˈA", "QsˈA"], "Reyes": ["ɹˈAəs", "ɹˈAəs"],
  "Lazar": ["ləzˈɑɹ", "ləzˈɑː"], "Ilse": ["ˈɪlsə", "ˈɪlsə"], "Asha": ["ˈæʃə", "ˈaʃə"],
}
