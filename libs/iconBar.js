import { ignoreEvent } from './common'

import { tooltip } from './tooltip'

import Konva from 'konva/lib/Core'
import { Rect } from 'konva/lib/shapes/Rect'
import { Text } from 'konva/lib/shapes/Text'
import { Line } from 'konva/lib/shapes/Line'
import { Image as kImage } from 'konva/lib/shapes/Image'

export class iconBar {

	constructor ( stage, opts = {} ) {

		// Options and defaults
		['icons','x','y','width','height'].forEach( o => {
			if ( !( o in opts ) ) {
				throw( `iconBar: parameter '${o}' not specified!` );
			}
		})
		stage?.base?.incInitCnt();

		const defaults = {
			// x, y
			// width, height	// w&h of icon, total dimension += 2*(frameWidth+framePadding)
			spacing: 5,

			frameColor: 'gray',
			framePadding: 2,
			frameWidth: 1,
			frameFill: null,
			backgroundFill: 'white',

			highlightColor: '#FFA99A',
			highlightFrame: '#8c3627',

			default: null, // index of icon
			active: null,

			// icons: [{
			// }]
			sticky: true,	// icon remains active after mouseup/touchend?
			//disabled: true,	// disable whole bar

			// toolTipFontSize: 10,
			// toolTipFill: 'yellow',

			direction: 'v',	// v | h (vertical | horizontal )

			shareModesWith: null,		// [] or function returning [] of iconBars that should be deactivated when icon of this iconBar is activated

			useExistingIconBarLayer: true,	// are all iconBars placed in one layer?
			moveLayerToTop: true,

			// initDone: <Promise>,		// will be Promise that fullfilles when init is completed

			tooltipTextCSS:
				'position:absolute;'+
				'pointer-events:none;'+
				'background:rgba(20, 24, 31, 0.92);'+
				'color:#fff;'+
				'padding:6px 10px;'+
				'border-radius:6px;'+
				'font-size:13px;'+
				'display:none;'+
				'z-index:10;'
		}
		const defaultIcon = {
			// extraSpace: 	// no icon, leave extra Space

			// kCreateFunc: function (x,y,iconBarObj)	// function returns KONVA Object|[KONVA Objects]|Promise|[Promises] on coords x, y OR
			// src: set image.src OR
			// text: text to display (object with options for Konva.Text({}))
			// toolTip: null,
			tooltipText: null,
			cursor: null,		// cursor, when activated
			cursorOver: null,	// cursor, when "mouseover", e.g. "url(icon.png) 16 16, auto"
			tooltipImage: null,
			modifier: null,		// 'plus' or 'minus' - adds green plus or red minus overlay
			on: () => 1,
			off: () => 1,
		}
		const defaultTextOptions = {
			align: 'center',
			verticalAlign: 'middle',
			fontSize: 20,
		}

		Object.assign( this, defaults, opts );
		this.stage = stage;
		// search iconBar Layer or create new
		if ( this.useExistingIconBarLayer ) {
			const layerName = 'bw__IconBarLayer';
			const layer = stage.getAttr(layerName);
			if ( layer ) {
				this.layer = layer
			} else {
				this.layer = new Konva.Layer();
				stage.add( this.layer );
				stage.setAttr( layerName, this.layer );
			}
		} else {
			this.layer = new Konva.Layer();
			stage.add( this.layer );
		}
		if ( this.moveLayerToTop ) {
			this.layer.moveToTop();
		}
		this.kGroup = new Konva.Group();
		this.layer.add( this.kGroup );

		//Draw icon bar background first if needed
		if ( this.frameWidth || this.backgroundFill || this.highlightColor ) {
			this.kBackground = new Konva.Rect({
				x: this.x,
				y: this.y,
				width: this.width + 2*this.framePadding,
				height: this.getOverallHeight(),
				// stroke: this.frameColor,
				// strokeWidth: 1,
				fill: this.backgroundFill,
				dontGrayOut: true,
			});
			this.kGroup.add( this.kBackground );
		}

		// tooltipText ?
		if ( this.icons?.some( i => i.tooltipText )) {
			const container = stage.container();
			this.tooltip = document.createElement('div');
			this.tooltip.style.cssText = this.tooltipTextCSS;
			container.style.position = 'relative';
			container.appendChild(this.tooltip);
		}

		// Icons
		const wp = this.frameWidth + this.framePadding;
		let x = this.x, y = this.y;
		const loadPrs = [];
		this.icons.forEach( (i,nr) => {

			if ( i.extraSpace ) {

				if ( this.direction=='v' ) {
					y += i.extraSpace===true ? this.height + 2*wp : i.extraSpace;
				} else {
					x += i.extraSpace===true ? this.width + 2*wp: i.extraSpace;
				}

			} else {
				// i is altered!

				i = Object.assign( {}, defaultIcon, i );
				// image-tooltip?
				if ( i.tooltipImage && !this.tooltip ) {
					this.tooltip = new tooltip(this.stage);
					this.stage.on( 'mouseleave', (ev) => {
						if ( ignoreEvent( this.stage, ev ) ) {
							return;
						}
						this.tooltip.hide()
				 	})
				}

				// frame
				if ( this.frameWidth || this.frameFill || this.highlightColor ) {
					i.kFrame = new Konva.Rect({
						x, y,
						width: this.width + 2*wp,
						height: this.height + 2*wp,
						stroke: this.frameColor,
						strokeWidth: this.frameWidth,
						fill: this.frameFill,
						dontGrayOut: true,
					});
					this.kGroup.add( i.kFrame );
				}

				// draw KONVA object?
				if ( i.kCreateFunc ) {
					const kGroup = this.kGroup;
					const res = i.kCreateFunc( x + wp, y + wp, this );
					loadPrs.push(
						Promise
							.all( Array.isArray(res) ? res : [res] )
							.then( kObjs => kObjs.forEach( kObj => {
								if ( kObj ) {
									kGroup.add( kObj );
								}
								if ( i.kIcon ) {
									i.kIcon.moveToTop();
								}
						}))
					)
				}

				// icon
				const rectAttr = {
					width: this.width,
					height: this.height,
					x: x + wp,
					y: y + wp,
				};


				// interactivity
				const setInteract = (kObj) => {
					kObj.on( 'mousedown touchstart', (ev) => {
						if ( !this.disabled ) {
							ev.cancelBubble = true;
							if ( ev.evt ) {		// ev.evt might not be present (e.g. during demoAnimation)
								ev.evt.preventDefault();	// e.g. no blur in input fields
								ev.evt.stopPropagation();
							}
							this.clickOn( nr, ev );
						}
					});
					kObj.on( 'click tap', (ev) => {
						if ( !this.disabled ) {
							ev.cancelBubble = true;
							if ( ev.evt ) {		// ev.evt might not be present (e.g. during demoAnimation)
								ev.evt.preventDefault();	// e.g. no blur in input fields
								ev.evt.stopPropagation();
							}
						}
					});
					if ( !this.sticky ) {
						kObj.on( 'mouseup touchend mouseleave', (ev) => {
							if ( ignoreEvent( this.stage, ev ) ) {
								return;
							}
							this.deactivate( ev );
					 	});
					}
					if ( i.cursorOver ) {
						kObj.on( 'mouseenter', () => {
							if ( !this.disabled ) {
								this.cursorSaved = document.body.style.cursor;
								document.body.style.cursor = i.cursorOver;
								this.cursorSet = document.body.style.cursor;
							}
						});
						kObj.on( 'mouseleave', (ev) => {
							if ( !this.disabled ) {
								if ( ignoreEvent( this.stage, ev ) ) {
									return;
								}
								if ( document.body.style.cursor == this.cursorSet ) {
									document.body.style.cursor = this.cursorSaved
									this.cursorSet = null;
								}
							}
						});
					}
					if ( i.tooltipImage ) {
						kObj.on( 'mouseenter', () => this.tooltip.showImage( i.tooltipImage ) );
						kObj.on( 'mouseleave', (ev) => {
							if ( ignoreEvent( this.stage, ev ) ) {
								return;
							}
							this.tooltip.hide();
						});
					}
					if ( i.tooltipText ) {
						kObj.on('mouseenter', (ev) => {
							if ( ignoreEvent( this.stage, ev ) ) {
								return;
							}
							this.tooltip.textContent = i.tooltipText;
							this.tooltip.style.display = 'block';
						});
						kObj.on('mousemove', (ev) => {
							if ( ignoreEvent( this.stage, ev ) ) {
								return;
							}
							const pos = this.stage.getPointerPosition();
							if (!pos) return;
							this.tooltip.style.left = `${pos.x + 12}px`;
							this.tooltip.style.top = `${pos.y + 12}px`;
						});
						kObj.on('mouseleave', (ev) => {
							if ( ignoreEvent( this.stage, ev ) ) {
								return;
							}
							this.tooltip.style.display = 'none';
						});
					}
				}

				// Function to create modifier overlay (plus/minus)
				const createModifierOverlay = (modifier, iconX, iconY) => {
					if (!modifier || (modifier !== 'plus' && modifier !== 'minus')) return null;

					/*
					const modifierSize = Math.min(this.width, this.height) * 0.4;
					const modifierX = iconX + this.width - modifierSize + wp - 1;
					const modifierY = iconY + this.height - modifierSize + wp - 1; // Lower right corner
					*/

					const modifierSize = Math.min(this.width + 2*wp, this.height + 2*wp);
					const modifierX = iconX;
					const modifierY = iconY;


					// White background square
					const bgSquare = new Konva.Rect({
						x: modifierX,
						y: modifierY,
						width: modifierSize,
						height: modifierSize,
						fill: 'white',
						// stroke: '#ccc',
						// strokeWidth: 1,
						// cornerRadius: 2,
						dontGrayOut: true,
						opacity: 0.8,
					});

					// Plus or minus symbol
					const symbolColor = modifier === 'plus' ? '#28a745' : '#dc3545'; // Green for plus, red for cross
					const symbol = modifier === 'plus' ? '+' : 'X';

					const symbolSize = modifierSize;
					const strokeWidth = Math.max(2, Math.round(symbolSize * 0.06));
					// Group to hold the cross so it can be added as a single element
					const symbolGroup = new Konva.Group({
						x: modifierX,
						y: modifierY,
						width: symbolSize,
						height: symbolSize,
						listening: false,
						dontGrayOut: true,
					});
					// Diagonal from top-left to bottom-right
					const line1 = new Konva.Line({
						points: [2, 2, symbolSize - 2, symbolSize - 2],
						stroke: symbolColor,
						strokeWidth,
						lineCap: 'round',
						lineJoin: 'round',
						dontGrayOut: true,
						opacity: 0.6
					});
					// Diagonal from top-right to bottom-left
					const line2 = new Konva.Line({
						points: [symbolSize - 2, 2, 2, symbolSize - 2],
						stroke: symbolColor,
						strokeWidth,
						lineCap: 'round',
						lineJoin: 'round',
						dontGrayOut: true,
						opacity: 0.6
					});
					// symbolGroup.add(bgSquare);
					symbolGroup.add(line1);
					symbolGroup.add(line2);

					// const symbolText = new Konva.Text({
					// 	x: modifierX,
					// 	y: modifierY,
					// 	width: modifierSize,
					// 	height: modifierSize,
					// 	text: symbol,
					// 	fontSize: modifierSize,
					// 	fontFamily: 'Arial, sans-serif',
					// 	fontStyle: 'bold',
					// 	fill: symbolColor,
					// 	align: 'center',
					// 	verticalAlign: 'middle',
					// 	dontGrayOut: true,
					// });

					return symbolGroup;
				}

				if ( i.src ) {
					// create image
					const me = this;
					const image = new Image();
					const pr = new Promise( res => {
						image.onload = res;
						image.src = i.src;
					});
					loadPrs.push(
						pr.then( () => {
							i.kIcon = new Konva.Image( Object.assign( { image }, rectAttr ) );
							me.icons[nr].kIcon = i.kIcon;

							setInteract( i.kIcon );
							me.kGroup.add( i.kIcon );
						})
					);

				} else if ( i.text ) {
					// text as icon given?
					i.kIcon = new Konva.Text( Object.assign( {}, defaultTextOptions, i.text, rectAttr ));

					setInteract( i.kIcon );
					this.kGroup.add( i.kIcon );

				} else {
					// no image.src -> draw invisible rectangle
					// (hit area e.g. for icon created by kCreateFunc())
					i.kIcon = new Konva.Rect( Object.assign( {}, rectAttr, {
						fill: 'white',
						opacity: 0,
						dontGrayOut: true,
					} ));

					setInteract( i.kIcon );
					this.kGroup.add( i.kIcon );

				}

				// Add modifier overlay if specified
				if ( i.modifier ) {

					const modifierElements = createModifierOverlay( i.modifier, x, y );
					loadPrs.push(
						Promise.all( Array.isArray(modifierElements) ? modifierElements : [modifierElements] )
						.then( kObjs => kObjs.forEach( kObj => {
							if ( kObj ) {
								this.kGroup.add( kObj );
								kObj.moveToTop(); // Ensure modifier is on top
							}
						}))
					);
					i.kModifierElements = modifierElements;
				}

				// get position for next icon
				// const offs = nr*( this.spacing + this.height+2*wp );
				if ( this.direction=='v' ) {
					y += this.spacing + this.height + 2*wp;
				} else {
					x += this.spacing + this.width + 2*wp;
				}

				this.icons[nr] = i;
			}
		})

		const me = this;
		this.initDone = Promise.all( loadPrs )
			.then( () => {
				me.setDefault();
				me.layer.draw();
			});

		stage?.base?.decInitCnt();
	}

	///////////////////////////////////

	exSpc () {
		const frameWithPadding = 2 * ( this.frameWidth + this.framePadding );
		// extraSpace durchgehen
		let extraSpaceCnt = 0, extraSpace = 0;
		this.icons.forEach( i => {
			if ( i.extraSpace && i.extraSpace!==true ) {
				extraSpaceCnt++;
				extraSpace += i.extraSpace;
			}
		});
		return [ frameWithPadding, extraSpaceCnt, extraSpace ];
	}

	getOverallHeight () {
		const [ frameWithPadding, extraSpaceCnt, extraSpace ] = this.exSpc();
		// Höhe berechnen
		return this.direction=='v' ?
			(this.icons.length-extraSpaceCnt) * ( this.spacing + this.height + frameWithPadding ) - this.spacing + extraSpace :
			this.height + frameWithPadding;
	}

	getOverallWidth () {
		const [ frameWithPadding, extraSpaceCnt, extraSpace ] = this.exSpc();
		// Breite berechnen
		return this.direction=='v' ?
			this.width + frameWithPadding :
			(this.icons.length-extraSpaceCnt) * ( this.spacing + this.width + frameWithPadding ) - this.spacing + extraSpace;
	}

	///////////////////////////////////

	setDefault () {
		if ( !this.disabled && this.default!==null && this.sticky ) {
			this.clickOn( this.default );
		}
	}

	clickOn ( index, ev ) {
		const saved_active = this.active;
		this.deactivate();
		if ( this.shareModesWith ) {
			const ar = typeof this.shareModesWith === 'function' ? this.shareModesWith() : this.shareModesWith;
			ar.forEach( iconBar => {
				if ( iconBar && iconBar!=this ) {
					iconBar.deactivate();
				}
			})
		}
		if ( saved_active===null || saved_active!=index ) {
			this.activate( index, ev );
		}
	}

	deactivate () {
		if ( this.active!==null ) {
			const icon = this.icons[ this.active ];
			if ( icon.kFrame ) {
				icon.kFrame.fill( this.frameFill );
				icon.kFrame.stroke( this.frameColor );
			}
			this.layer.batchDraw();

			if ( icon.off ) {
				icon.off();
			}

			if ( icon.cursor ) {
				document.body.style.cursor = "default";
			}
			this.active = null;
		}
	}

	activate ( index, ev ) {
		this.deactivate();
		const icon = this.icons[index];
		if ( icon.kFrame ) {
			icon.kFrame.fill( this.highlightColor );
			icon.kFrame.stroke( this.highlightFrame );
		}
		this.layer.batchDraw();

		this.active = index;
		if ( icon.on ) {
			icon.on(ev);
		}

		if ( icon.cursor ) {
			document.body.style.cursor = icon.cursor;
		}
	}

	isActive ( index ) {
		return this.active === index;
	}

	///////////////////////////////////

	disableBar ( disabled=true ) {
		this.disabled = disabled;
		if ( disabled ) {
			this.deactivate();
		}
	}

	hideBar ( hidden=true ) {
		this.disableBar( hidden );
		this.kGroup.visible( !hidden );
		this.layer.batchDraw();
	}

	destroy () {
		this.kGroup.destroy();
		if ( !this.useExistingIconBarLayer ) {
			this.layer.destroy();
		}
	}
}
