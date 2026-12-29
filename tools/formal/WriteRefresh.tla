---- MODULE WriteRefresh ----
\* The write-refresh rule as a state machine, the TLA+ twin of tests/panel/write-refresh-state-model.ts.
\* Rules and places are the same as tests/panel/write-refresh-model.ts. Paths are renamed per trace by the converter.
EXTENDS FiniteSets

VARIABLES obligations, call

Outcomes == {"ok", "refused", "threw"}
Paths == {"p1", "p2", "p3", "p4", "p5", "p6", "*"}

Writes == {"file.stage", "file.discard", "repo.commit", "repo.undoCommit",
           "worktree.remove", "repo.switch", "file.create", "file.trash"}

\* The read the panel makes after each write
ReadOf(n) == IF n \in {"file.stage", "file.discard", "repo.commit", "repo.undoCommit"}
             THEN "repo.status" ELSE "repos.list"

\* The outcomes after which the panel reads
After(n) == IF n \in {"file.stage", "file.discard", "repo.commit", "repo.undoCommit"} THEN Outcomes
            ELSE IF n = "worktree.remove" THEN {"ok", "threw"}
            ELSE {"ok"}
Reads == {"repo.status", "repos.list", "other"}

vars == <<obligations, call>>

\* A read without a path ("*") covers every repository.
SamePlace(a, b) == a = "*" \/ b = "*" \/ a = b

Init == obligations = {} /\ call = [name |-> "start", path |-> "*", outcome |-> "none"]

Write(n, p, o) ==
  /\ obligations' = IF o \in After(n)
                    THEN obligations \cup {[read |-> ReadOf(n), place |-> p]}
                    ELSE obligations
  /\ call' = [name |-> n, path |-> p, outcome |-> o]

Read(n, p) ==
  /\ obligations' = {ob \in obligations : ~(ob.read = n /\ SamePlace(ob.place, p))}
  /\ call' = [name |-> n, path |-> p, outcome |-> "none"]

\* The trace may end only when no write is waiting for its read.
End ==
  /\ obligations = {}
  /\ UNCHANGED obligations
  /\ call' = [name |-> "End", path |-> "*", outcome |-> "none"]

Next ==
  \/ \E n \in Writes, p \in Paths \ {"*"}, o \in Outcomes : Write(n, p, o)
  \/ \E n \in Reads, p \in Paths : Read(n, p)
  \/ End

Spec == Init /\ [][Next]_vars
====
