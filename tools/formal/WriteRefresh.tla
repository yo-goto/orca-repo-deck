---- MODULE WriteRefresh ----
\* The write-refresh rule as a state machine, the TLA+ twin of tests/panel/write-refresh-state-model.ts.
\* Rules and places are the same as tests/panel/write-refresh-model.ts. trust.add is the rule both of its senders satisfy. Paths are renamed per trace by the converter.
EXTENDS FiniteSets

CONSTANT Places
VARIABLES obligations, call

Outcomes == {"ok", "refused", "threw"}
Paths == Places \cup {"*"}

Writes == {"file.stage", "file.discard", "repo.commit", "repo.undoCommit",
           "worktree.remove", "repo.switch", "file.create", "file.trash",
           "repo.fetch", "trust.add", "trust.revoke"}

\* The read the panel makes after each write
ReadOf(n) == IF n \in {"file.stage", "file.discard", "repo.commit", "repo.undoCommit"}
             THEN "repo.status" ELSE "repos.list"

\* The outcomes after which the panel reads
After(n) == IF n \in {"file.stage", "file.discard", "repo.commit", "repo.undoCommit"} THEN Outcomes
            ELSE IF n = "repo.fetch" THEN Outcomes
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

\* Properties, written from the requirements and not from the actions above.

TypeOK ==
  /\ obligations \subseteq [read : {"repo.status", "repos.list"}, place : Paths \ {"*"}]
  /\ call \in [name : Writes \cup Reads \cup {"start", "End"}, path : Paths, outcome : Outcomes \cup {"none"}]

\* A trace never ends while a write still waits for its read.
EndMeansFresh == call.name = "End" => obligations = {}

\* After a read of a place, no write of that place waits for that read.
ReadSettles ==
  [][call'.name \in Reads => \A ob \in obligations' : ~(ob.read = call'.name /\ SamePlace(ob.place, call'.path))]_vars

\* A write never settles an earlier write.
WriteKeeps == [][call'.name \in Writes => obligations \subseteq obligations']_vars

\* The rule itself, written out per write from what the panel does (src/panel/), apart from ReadOf and After above.
WriteLeavesRead ==
  [][
    LET statusWrites == {"file.stage", "file.discard", "repo.commit", "repo.undoCommit"}
        listWrites == {"repo.switch", "file.create", "file.trash", "trust.add", "trust.revoke"}
        waits(r) == obligations' = obligations \cup {[read |-> r, place |-> call'.path]}
        unchanged == obligations' = obligations
    IN /\ call'.name \in statusWrites => waits("repo.status")
       /\ (call'.name \in listWrites /\ call'.outcome = "ok") => waits("repos.list")
       /\ (call'.name \in listWrites /\ call'.outcome # "ok") => unchanged
       /\ call'.name = "repo.fetch" => waits("repos.list")
       /\ (call'.name = "worktree.remove" /\ call'.outcome # "refused") => waits("repos.list")
       /\ (call'.name = "worktree.remove" /\ call'.outcome = "refused") => unchanged
  ]_vars
====
