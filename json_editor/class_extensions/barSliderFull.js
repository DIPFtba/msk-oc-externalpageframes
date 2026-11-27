import { barSlider_freePaintMarker_freeLabels_insertButtons } from "../../libs/barSlider";
import { addScoring, dp2labFncInputRegExp } from "../common";

export class barSliderFullFromSchema extends barSlider_freePaintMarker_freeLabels_insertButtons {

	constructor ( base, opts = {}, addMods={}  ) {

		changeChildModule({
			// Alle textFrame log haben noch extraLog "f"
			logs: {
				labelEditStart : {
					f: "Position des Feldes: Erster Buchstabe horizontale Position l|m|r, zweiter Buchstabe vertikale Position t|b	"
				},
				labelChanged : {
					f: "Position des Feldes: Erster Buchstabe horizontale Position l|m|r, zweiter Buchstabe vertikale Position t|b	"
				},
				labelChangeCancelled : {
					f: "Position des Feldes: Erster Buchstabe horizontale Position l|m|r, zweiter Buchstabe vertikale Position t|b	"
				},
				inputRevert : {
					f: "Position des Feldes: Erster Buchstabe horizontale Position l|m|r, zweiter Buchstabe vertikale Position t|b	"
				},
				inputRevertLen : {
					f: "Position des Feldes: Erster Buchstabe horizontale Position l|m|r, zweiter Buchstabe vertikale Position t|b	"
				},
				keyDown : {
					f: "Position des Feldes: Erster Buchstabe horizontale Position l|m|r, zweiter Buchstabe vertikale Position t|b	"
				},
				labelBlur : {
					f: "Position des Feldes: Erster Buchstabe horizontale Position l|m|r, zweiter Buchstabe vertikale Position t|b	"
				},
				labelOutsideClick : {
					f: "Position des Feldes: Erster Buchstabe horizontale Position l|m|r, zweiter Buchstabe vertikale Position t|b	"
				},
		}});

		base.incInitCnt();

		// BarSlider Defs
		if ( opts.width<= 0 ) {
			opts.width += base.width - opts.x;
		}

		// freePaint Defs
		if ( !opts.paintLines || !opts.modeIconBarDef ) {
			// no freePaint!
			opts.paintLines = null;
			opts.modeIconBarDef = null;
		} else {
			if ( opts.modeIconBarDef.x<0 ) {
				opts.modeIconBarDef.x += base.width;
			}
			if ( opts.modeIconBarDef.y<0 ) {
				opts.modeIconBarDef.y += base.height;
			}
		}

		// freeLabels Defs
		if ( opts.freeLabelDefs ) {
			const defEd = opts.freeLabelDefs.defEd;
			if ( defEd ) {
				// inputRegexp erzeugen
				if ( ( defEd.pdp || defEd.dp ) && opts.freeLabelDefs.insertButtons && opts.freeLabelDefs.insertButtons.texts && opts.freeLabelDefs.insertButtons.texts.length>0 ) {
					defEd.units = opts.freeLabelDefs.insertButtons.texts.join('|');
				}
				dp2labFncInputRegExp( defEd, opts );
			}
			opts.freeLabels = [];

			const hdefs = {
				left: {
					x: (def) => opts.x - def.width - 1,
					align: 'right',
				},
				middle: {
					xFnc: (def) => function () {
						return Math.min( opts.x+opts.width-def.width-1, Math.max( opts.x+1, this.val2x( this.pos )-def.width/2 ) )
					},
				},
				right: {
					x: opts.x + opts.width + 1,
					align: 'left',
				},
			};
			const hdefs_ch = {
				left: 'l',
				middle: 'm',
				right: 'r',
			}
			const vdefs = {
				top: {
					y: opts.y-29,
				},
				bottom: {
					y: opts.y+opts.height+6,
				}
			}
			const vdefs_ch = {
				top: 't',
				bottom: 'b',
			}
			for ( const hdef in hdefs) {
				for ( const vdef in vdefs ) {
					const hOpts = opts.freeLabelDefs[hdef];
					if ( hOpts && hOpts[vdef] ) {
						const def = hOpts[`${vdef}Edit`] ? opts.freeLabelDefs.defEd : opts.freeLabelDefs.defNonEd;
						const allOpts = Object.assign({
								value: hOpts[`${vdef}Text`],
							}, hdefs[hdef], vdefs[vdef], def,
							{ extraLog: { f: hdefs_ch[hdef]+vdefs_ch[vdef] } }
						);
						for ( const k in allOpts ) {
							if ( typeof(allOpts[k]) === 'function' ) {
								allOpts[k] = allOpts[k]( def )
							}
						}
						opts.freeLabels.push( allOpts );
					}
				}
			}

			// insertButtons Defs
			if ( opts.freeLabelDefs.insertButtons && opts.freeLabelDefs.insertButtons.texts && opts.freeLabelDefs.insertButtons.texts.length>0 ) {
				const buts = opts.freeLabelDefs.insertButtons;
				if ( buts.x<0 ) {
					buts.x += base.width;
				}
				if ( buts.y<0 ) {
					buts.y += base.height;
				}
				if ( !buts.height ) {
					buts.height = buts.width;
				}
				opts.insertIconDefs = [ buts ];
				if ( buts.fontSize ) {
					opts.insertIconBarDef = { fontSize: buts.fontSize };
				}
			}

			delete opts.freeLabelDefs;
		}


		super( base, opts );

		this.rwFreeLabels = this.freeLabels.filter( l => !l.readonly );
		addScoring( this, opts, addMods.Parser );

		base.decInitCnt();
	}

	scoreDefType (varName) {
		return varName.match( /^V_Input_\w+_\d+$/ ) ? this.labType : 'Integer';
	}

	scoreDef ( exportAll=false ) {
		const res = {};
		if ( this.readonly ) {
			return res;
		}

		const pref = this.dataSettings?.variablePrefix;
		if ( pref ) {

			if ( !this.readonly_bar ) {
				res[`V_Input_${pref}_Val`] = Math.round( this.pos * this.dataSettings.xMult );
			}

			if ( this.rwFreeLabels?.length>0 ) {
				this.rwFreeLabels.forEach( (fl,i) => {
					res[`V_Input_${pref}_${i+1}`] = this.labValFnc( fl.textObj ? fl.textObj.value : '' );
				});

				if ( this.dataSettings.createStatusAllVars && this.initData.l ) {
					res[`V_Status_${pref}_All`] = +( this.pos != this.initData.pos &&
							this.rwFreeLabels.every( (lab,i) => lab.textObj && lab.textObj.value != this.initData.l[i] ) ) ? 1 : 0;
				}

			} else if ( this.dataSettings.createStatusAllVars ) {
				res[`V_Status_${pref}_All`] = ( this.pos != this.initData.pos ) ? 1 : 0;
			}
		}

		if ( this.computeScoringVals ) {
			this.computeScoringVals( res , exportAll );
		}
		return res;
	}
}
