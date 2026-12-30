#!/bin/zsh
# gen.sh <name> <out> <image1> [more images...]  (extra text on stdin)
S=${0:A:h}; B=$(ls -d ~/.vscode/extensions/openai.chatgpt-*/bin/macos-aarch64/codex | tail -1)
out=$2; d=$S/gen/run-$out; mkdir -p $d; imgs=(); for f in ${@:3}; do cp $S/gen/$f $d/; imgs+=(-i $d/$f); done
{ cat $S/gen/${1}.txt; cat; echo "Save the finished image in the current folder as out.png (copy the generated file as it is) and stop."; } > $d/prompt.txt
"$B" exec --skip-git-repo-check -s workspace-write -C $d $imgs - < $d/prompt.txt > $d/log.txt 2>&1
ls -la $d/out.png || tail -20 $d/log.txt
