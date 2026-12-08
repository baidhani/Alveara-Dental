# Final-tree BR-7 attempt 1: why the enclosing task reported 0

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-08

**The authoritative result is exit 9.** Three records agree:
- `br7-final-run.driver.exit.txt` contains `9`;
- `br7-final-run.driver.out` ends `DRIVER STATUS: exit 9; finalization: ok (hashes.txt: 68 files, complete coverage, re-check OK); first failure: X exit 1`;
- `outer-task.output` line 1 reads `launcher exit 9`.

**Why the task said 0:** the background task the agent started was:

```
bash /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/br7-final-script-r3/LAUNCH.txt; echo "launcher exit $?"
```

- The `; echo …` was added by the agent. It is not part of the reviewed `LAUNCH.txt`, and it isn't in the Go's command.
- The task's own completion status is the status of that trailing `echo`, which is 0. The tool appended `[exited with code 0]` to the task output, and the task notification reported "exit code 0".
- That 0 is an artifact of the wrapper. It is **not** the result of `LAUNCH.txt` or the driver.

**Lesson for any later attempt:** run exactly the command quoted in the Go, with nothing after it, so the task status equals the launcher's exit code.
