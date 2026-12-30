# Flags

The drawings of `svg/` come from [country-flags](https://github.com/hampusborgos/country-flags), read on
2026-12-30, which took them from Wikimedia Commons. Their authors state: "The flags are not under
copyright protection since flags are in public domain (there may be other restrictions on how the flag
can be used though)". They were made lighter with [SVGO](https://github.com/svg/svgo), which also took
their titles out: a phone must not read the name of the country in them.

- `countries.json` is written by `node tools/flags.ts`, from the lists of `tools/flags/`: never by hand.
- `questions.json` holds the written questions, with their source.
