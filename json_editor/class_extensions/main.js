import '../../examples/main.css';

const configFileName = "extres_config.json";
const schemaFileName = "extres_config.schema.json";

function loadJSON () {

	fetch( configFileName )
		.then( response => {
			if ( !response.ok ) {
				throw new Error( `ExtRes: Error reading '${configFileName}'!` );
			}
			return response.json();
		})
		.then( json => initJSON( json ) )
		.catch( error => console.error( error ) );

}

import { getEPFFolderName } from '../common';

function startImportSchemaListener () {

	// listener for providing JSON SCHEMA to ItemBuilder
	window.addEventListener(
		"message",
		(event) => {

			try {
				const { callId } = JSON.parse(event.data);
				if ( callId !== undefined && callId.includes("importJsonData") ) {

					fetch( schemaFileName )
						.then( response => {
							if ( !response.ok ) {
								throw new Error( `ExtRes: Error reading '${schemaFileName}'!` );
							}
							return response.json();
						})
						.then( jsonSchema => {

							const pass_data = {
								jsonSchema,
								configFileName: getEPFFolderName() + '/' + configFileName,
								callId
							};
							window.parent.postMessage( JSON.stringify( pass_data ), '*' );

						})
						.catch( error => console.error( error ) );

				}
			} catch (e) {}
		},
		false );
}

function initExtRes () {
	startImportSchemaListener();
	loadJSON();
}


import { baseInits } from '../../libs/baseInits';
import { clearCfgJson, addStatusVarDef } from '../common';

/// #if __CLASS == 'barPlot'
import { barPlotFromSchema } from './barPlot';
/// #elif __CLASS == 'barSlider'
import { barSliderFromSchema } from './barSlider';
/// #elif __CLASS == 'barSliderFull'
import { barSliderFullFromSchema } from './barSliderFull';
/// #elif __CLASS == 'chatBotJson'
import { chatBotJsonFromSchema } from './chatBotJson';
/// #elif __CLASS == 'chatTextAudio'
import { chatTextAudioFromSchema } from './chatTextAudio';
/// #elif __CLASS == 'vueExamplePropsEmit'
import { vueExamplePropsEmitFromSchema } from './vueExamplePropsEmit';
/// #elif __CLASS == 'vueExamplePinia'
import { vueExamplePiniaFromSchema } from './vueExamplePinia';
/// #elif __CLASS == 'connectedFrames'
import { connectedFramesFromSchema } from './connectedFrames';
/// #elif __CLASS == 'filledBar'
import { filledBarFromSchema } from './filledBar';
/// #elif __CLASS == 'freePaint'
import { freePaintFromSchema } from './freePaint';
/// #elif __CLASS == 'freePaintMult'
import { freePaintMultFromSchema } from './freePaintMult';
/// #elif __CLASS == 'freePaintRecog'
import { freePaintRecogFromSchema } from './freePaintRecog';
/// #elif __CLASS == 'imageHighlighting'
import { imageHighlightingFromSchema } from './imageHighlighting';
/// #elif __CLASS == 'inputfield'
import { inputfieldFromSchema } from './inputfield';
/// #elif __CLASS == 'inputGrid'
import { inputGridFromSchema } from './inputGrid';
/// #elif __CLASS == 'numbersByPictures'
import { numbersByPicturesFromSchema } from './numbersByPictures';
/// #elif __CLASS == 'pikasTextEntry'
import { pikasTextEntryFromSchema } from './pikasTextEntry';
/// #elif __CLASS == 'numberLine'
import { numberLineFromSchema } from './numberLine';
/// #elif __CLASS == 'numberLineWithAnnotations'
import { numberLineWithAnnotationsFromSchema } from './numberLineWithAnnotations';
/// #elif __CLASS == 'numberLineWithArcs'
import { numberLineWithArcsFromSchema } from './numberLineWithArcs';
/// #elif __CLASS == 'pointArea'
import { pointAreaFromSchema } from './pointArea';
/// #elif __CLASS == 'pointAreaExt'
import { pointAreaExtFromSchema } from './pointAreaExt';
/// #elif __CLASS == 'ratings'
import { ratingsFromSchema } from './ratings';
/// #elif __CLASS == 'recordAudio'
import { recordAudioFromSchema } from './recordAudio';
/// #elif __CLASS == 'rectArrayMarkable'
import { rectArrayMarkableFromSchema } from './rectArrayMarkable';
/// #elif __CLASS == 'stampImages'
import { stampImagesFromSchema } from './stampImages';
/// #elif __CLASS == 'inputInserts'
import { inputInsertsFromSchema } from './inputInserts';
/// #elif __CLASS == 'textareaInserts'
import { textareaInsertsFromSchema } from './textareaInserts';
/// #elif __CLASS == 'vectors'
import { vectorsFromSchema } from './vectors';
/// #endif

import { ResolvablePromise } from '../common';
let baseInitialized = new ResolvablePromise();
// let jsonLoaded = new ResolvablePromise();	// for I18N

function initJSON ( json ) {

	if ( typeof json === 'string' ) {
		try {
			json = JSON.parse( json, true );
		} catch (e) {
			console.error( `Format-Error in JSON file '${configFileName}'` );
			return;
		}
	}
	// jsonLoaded.resolvePromise( json );	// for I18N

	const cfg = clearCfgJson( json );
	if ( cfg.dataSettings?.variablePrefix ) {
		cfg.dataSettings.variablePrefix = cfg.dataSettings.variablePrefix.trim();
	}

/// #if __CLASS == 'inputInserts' || __CLASS == 'textareaInserts' || __CLASS == 'recordAudio' || __CLASS == 'pikasTextEntry' || __CLASS == 'chatBotJson' || __CLASS == 'chatTextAudio' || __CLASS == 'vueExamplePropsEmit' || __CLASS == 'vueExamplePinia' || __CLASS == 'inputfield' || __CLASS == 'ratings'
	// base ohne Konva stage
	const base = new baseInits( { dataSettings: cfg.dataSettings } );
/// #elif __CLASS == 'imageHighlighting'
	let base = null;	// wird in class selbst erzeugt
/// #else
	const base = new baseInits( { container: 'container', dataSettings: cfg.dataSettings } );
/// #endif
	if ( base ) {
		baseInitialized.resolvePromise( base );
	}

/// #if __CANHAVESCORINGVALS
	// load Parser lazy or not
	(

		( cfg.dataSettings && (
				cfg.dataSettings.scoringVals && cfg.dataSettings.scoringVals.length>0 ||
				cfg.dataSettings.scoringVariables && cfg.dataSettings.scoringVariables.length>0
		) ) ?
			import( /* webpackChunkName: "sce" */ 'expr-eval' ).then( ({ Parser }) => ({ Parser }) ) :
			Promise.resolve({})

	).then( addMods => {
/// #else
		const addMods= {};
/// #endif

		// there will be subsequent inits
		base?.incInitCnt();

/// #if __CLASS == 'barPlot'
		const io = new barPlotFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'barSlider'
		const io = new barSliderFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'barSliderFull'
		const io = new barSliderFullFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'chatBotJson'
		const io = new chatBotJsonFromSchema( '#container', cfg, base );
/// #elif __CLASS == 'chatTextAudio'
		const io = new chatTextAudioFromSchema( '#container', cfg, base );
/// #elif __CLASS == 'vueExamplePropsEmit'
		const io = new vueExamplePropsEmitFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'vueExamplePinia'
		const io = new vueExamplePiniaFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'connectedFrames'
		const io = new connectedFramesFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'filledBar'
		const io = new filledBarFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'freePaint'
		const io = new freePaintFromSchema( base, cfg );
/// #elif __CLASS == 'freePaintMult'
		const io = new freePaintMultFromSchema( base, cfg );
/// #elif __CLASS == 'freePaintRecog'
		const io = new freePaintRecogFromSchema( base, cfg );
/// #elif __CLASS == 'imageHighlighting'
		const io = new imageHighlightingFromSchema( '#container', cfg, addMods ); // Das muss base selbst erzeugen!
		base = io.base;

		// base Inits von oben nachholen
		baseInitialized.resolvePromise( base );
		base.incInitCnt();

		/// #elif __CLASS == 'inputfield'
		const io = new inputfieldFromSchema( '#container', cfg, base, addMods );
/// #elif __CLASS == 'inputGrid'
		const io = new inputGridFromSchema( base, cfg );
/// #elif __CLASS == 'numbersByPictures'
		const io = new numbersByPicturesFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'pikasTextEntry'
		const io = new pikasTextEntryFromSchema( '#container', cfg, base, addMods );
/// #elif __CLASS == 'numberLine'
		const io = new numberLineFromSchema( base, cfg );
/// #elif __CLASS == 'numberLineWithAnnotations'
		const io = new numberLineWithAnnotationsFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'numberLineWithArcs'
		const io = new numberLineWithArcsFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'pointArea'
		const io = new pointAreaFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'pointAreaExt'
		const io = new pointAreaExtFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'ratings'
		const io = new ratingsFromSchema( '#container', cfg, base, addMods );
/// #elif __CLASS == 'recordAudio'
		const io = new recordAudioFromSchema( '#container', cfg, base, addMods );
/// #elif __CLASS == 'rectArrayMarkable'
		const io = new rectArrayMarkableFromSchema( base, cfg, addMods );
/// #elif __CLASS == 'stampImages'
		const io = new stampImagesFromSchema( base, cfg );
/// #elif __CLASS == 'inputInserts'
		const io = new inputInsertsFromSchema( '#container', cfg, base, addMods );
/// #elif __CLASS == 'textareaInserts'
		const io = new textareaInsertsFromSchema( '#container', cfg, base );
/// #elif __CLASS == 'vectors'
		const io = new vectorsFromSchema( base, cfg, addMods );
/// #endif

		addStatusVarDef( io, json );
		base.sendChangeState( io );

		///// getState Wrapper
		if ( io.getState ) {
			if ( process.env.NODE_ENV === 'production' ) {

				window.getState = () => {
					if ( !base?.isInitDone() ) {
						console.error("*** getState() called before initialization is done! ***");
					}
					return io.getState();
				}

			} else {

				window.getState = () => {
					if ( !base?.isInitDone() ) {
						console.error("*** getState() called before initialization is done! ***");
					}
					const jsonState = io.getState();
					try {
						const state = JSON.parse( jsonState );
						console.log( "*** getState() called:", state );
					} catch (e) {
						console.error("*** getState() called - Error parsing state:", e);
					}
					return jsonState;
				}
			}
		}

		///// setState Wrapper
		if ( io.setState ) {
			const prInitDone = base?.getInitDonePromise() ?? Promise.resolve();
			if ( process.env.NODE_ENV === 'production' ) {

				window.setState = (state) => prInitDone.then( io.setState.bind(io, state) );

			} else {

				window.setState = (jsonState) => {
					let state = {};
					try {
						state = JSON.parse( jsonState );
					} catch (e) {
						console.error("*** setState() called with invalid JSON state! ***");
					}
					if ( !base?.isInitDone() ) {
						console.warn("*** setState() called before initialization is done! The state will be applied after initialization. ***");
						return prInitDone.then( () => {
							console.log( "*** setState() executed:", state );
							io.setState( jsonState );
						});
					} else {
						console.log( "*** setState() called:", state );
						return io.setState( jsonState );
					}
				};
			}
		}

		base?.decInitCnt();

/// #if __CANHAVESCORINGVALS
	})
/// #endif
}

document.addEventListener( "DOMContentLoaded", initExtRes );

//////////////////////////////////////////////////////////////////////////////

// hack for IB request "importVariables" before base is initialized

function sendVarDecl (event) {

	try {
		const { callId } = JSON.parse(event.data);
		if ( callId !== undefined && callId.includes("importVariables") ) {
			// answer message when base is initialized
			baseInitialized.promise.then( base => base.fsm.answerVarDeclReq(callId) );
		}
	} catch (e) {}

}

function handleIBearlyVarImport () {
	window.addEventListener( "message", sendVarDecl, false );
	baseInitialized.promise.then( () => window.removeEventListener( "message", sendVarDecl ) );
}

handleIBearlyVarImport();

// //////////////////////////////////////////////////////////////////////////////

// // I18N support

// import { getI18nDescr } from '../common';

// async function sendI18nDescr (callId) {

// 	const json = await jsonLoaded.promise;

// 	const i18nData = getI18nDescr( json );

// 	// Send Message
// 	const data = {
// 		callId,
// 		i18nData,
// 	}
// 	baseInitialized.promise.then( base => base.fsm.postMessage( JSON.stringify( data ) ) );

// }

// ///////////////////////////////////////

// import { patchCfgI18n } from '../common';

// async function loadI18n ( i18n ) {

// 	// Wenn json geladen
// 	const json = await jsonLoaded.promise;
// 	// patch the CFG-JSON with the I18N-Strings
// 	patchCfgI18n( json, i18n );
// // console.log(json);

// 	// Wenn alles fertig initialisiert
// 	const base = await baseInitialized.promise;
// 	await base.fsm.getInitDonePromise();

// 	// dann als nächster Schritt die I18N-Strings laden
// 	setTimeout( () => {
// 		baseInitialized = new ResolvablePromise();
// 		jsonLoaded = new ResolvablePromise();
// 		handleIBearlyVarImport();

// 		let state = null;
// 		if ( window.getState ) {
// 			state = window.getState();
// 		}
// 		initJSON( json );
// 		if ( state ) {
// 			window.setState( state );
// 		}
// 	})
// }

// ///////////////////////////////////////

// function i18nListener (event) {

// 	try {
// 		const { callId, i18n } = JSON.parse(event.data);
// 		if ( callId !== undefined && callId.includes("importI18n") ) {
// 			sendI18nDescr( callId );
// 		} else if ( callId !== undefined && callId.includes("setI18n") ) {
// 			loadI18n( i18n );
// 		}
// 	}
// 	catch (e) {}

// }

// window.addEventListener( "message", i18nListener, false );

// // window.sendI18nDescr = sendI18nDescr;
// // window.loadI18n = loadI18n;
