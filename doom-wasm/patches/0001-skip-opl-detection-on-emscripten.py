#!/usr/bin/env python3
from pathlib import Path
import sys


source = Path(sys.argv[1])
text = source.read_text()


def replace_once(current, before, after):
    if current.count(before) != 1:
        raise SystemExit(f"Expected exactly one occurrence in {source}: {before!r}")
    return current.replace(before, after, 1)


text = replace_once(
    text,
    "    opl_init_result_t result1, result2;",
    "#ifndef __EMSCRIPTEN__\n"
    "    opl_init_result_t result1, result2;\n"
    "#endif",
)
text = replace_once(
    text,
    "    init_stage_reg_writes = 1;\n\n    result1 = OPL_Detect();",
    "    init_stage_reg_writes = 1;\n\n"
    "#ifdef __EMSCRIPTEN__\n"
    "    // The browser's audio callback cannot run while this synchronous\n"
    "    // startup path waits for it. The SDL driver uses the software OPL3\n"
    "    // emulator, so skip hardware detection and keep music enabled.\n"
    "    init_stage_reg_writes = 0;\n"
    "    printf(\"OPL_Init: Skipping chip detection in WebAssembly; using '%s' driver.\\n\", _driver->name);\n"
    "    return OPL_INIT_OPL3;\n"
    "#else\n"
    "    result1 = OPL_Detect();",
)
text = replace_once(text, "    return result2;\n}", "    return result2;\n#endif\n}")
source.write_text(text)