#!/bin/zsh
S=${0:A:h}; V=${S:h}/views
typeset -A L
L[morning]="The hour: early morning. The windows face WEST, so there is NO direct sun and NO sun patches on walls or floor: remove them. Soft, cool-neutral, bright hazy skylight from the windows, gentle and even, slightly pale; lamps and pendants are off (unlit). Any sky is pale, luminous and nearly white near the horizon, the sea pale silvery blue."
L[evening]="The hour: sunset. The low orange sun is over the sea to the north-west: deep golden-orange light rakes in from the windows, long soft warm patches on the walls and floor, the rest of the room falling into rich dusky brown shadow; lamps and pendants glow softly. Any sky is amber to gold with no clouds, the sea bronze with a glittering path of light toward the right, palms nearly silhouettes."
L[night]="The hour: late night. No daylight and no sun patches at all: remove them. Any sky is deep navy, the sea almost black-blue with a soft silver path of moonlight at the right under a full moon. The room is lit only by its own warm lamps (table lamp, pendants, and soft warm picture lights from the ceiling just out of frame), intimate pools of warm light and deep but readable shadows."
one() { cp $V/$1-afternoon.png $S/gen/$1-day.png; echo "$L[$2]" | $S/gen.sh time $1-$2 $1-day.png desk-$2.png >/dev/null; cp $S/gen/run-$1-$2/out.png $V/$1-$2.png && echo ok $1 $2; }
for v in ${@:2}; do one $v $1 & done; wait
