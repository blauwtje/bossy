import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const modulesDir = path.join(root, 'src/modules');
const load = (file) => import(pathToFileURL(path.join(root, file)).href);
const ITEMS = ["b","a","c","a","d","e","b","f","x","y"];
const TYPED_HELPER = /\bget(?:Number|Bool|List|String)\(/;

const CASES = {
  'abbreviate': [
    ["unset", {}, {"count":2,"text":"row:b,row:a","rows":["row:b","row:a"],"settings":{"limit":2,"upper":false,"drop":["e","f"],"prefix":"row:"}}],
    ["undefined options", null, {"count":2,"text":"row:b,row:a","rows":["row:b","row:a"],"settings":{"limit":2,"upper":false,"drop":["e","f"],"prefix":"row:"}}],
    ["primary", {"limit":3,"upper":"true","drop":"b,a,x","prefix":"+"}, {"count":3,"text":"+B,+A,+C","rows":["+B","+A","+C"],"settings":{"limit":3,"upper":true,"drop":["b","a","x"],"prefix":"+"}}],
    ["edge1", {"limit":"0","upper":"1","drop":" b, a ,,x","prefix":""}, {"count":0,"text":"","rows":[],"settings":{"limit":0,"upper":true,"drop":["b","a","x"],"prefix":""}}],
    ["edge2", {"limit":12,"upper":"yes","drop":"","prefix":"  s  "}, {"count":10,"text":"sB,sA,sC,sA,sD,sE,sB,sF,sX,sY","rows":["sB","sA","sC","sA","sD","sE","sB","sF","sX","sY"],"settings":{"limit":12,"upper":true,"drop":["e","f"],"prefix":"s"}}],
    ["edge3", {"limit":"5","upper":"false","drop":"B,A","prefix":"k"}, {"count":5,"text":"kb,ka,kc,ka,kd","rows":["kb","ka","kc","ka","kd"],"settings":{"limit":5,"upper":false,"drop":["B","A"],"prefix":"k"}}],
  ],
  'batcher': [
    ["unset", {}, {"count":0,"text":"","rows":[],"settings":{"offset":7,"max":10,"sorted":false,"suffix":"+"}}],
    ["undefined options", null, {"count":0,"text":"","rows":[],"settings":{"offset":7,"max":10,"sorted":false,"suffix":"+"}}],
    ["primary", {"offset":3,"max":"4","sorted":"1","suffix":":"}, {"count":0,"text":"","rows":[],"settings":{"offset":3,"max":4,"sorted":true,"suffix":":"}}],
    ["edge1", {"offset":"0","max":"0","sorted":"1","suffix":""}, {"count":0,"text":"","rows":[],"settings":{"offset":0,"max":1,"sorted":true,"suffix":"+"}}],
    ["edge2", {"offset":12,"max":12,"sorted":"yes","suffix":"  s  "}, {"count":0,"text":"","rows":[],"settings":{"offset":12,"max":12,"sorted":false,"suffix":"  s  "}}],
    ["edge3", {"offset":"5","max":"5","sorted":"false","suffix":"k"}, {"count":0,"text":"","rows":[],"settings":{"offset":5,"max":5,"sorted":false,"suffix":"k"}}],
  ],
  'bucket': [
    ["unset", {}, {"count":2,"text":"b,a","rows":["b","a"],"settings":{"width":3,"verbose":false,"upper":false,"fields":["a","b"]}}],
    ["undefined options", null, {"count":2,"text":"b,a","rows":["b","a"],"settings":{"width":3,"verbose":false,"upper":false,"fields":["a","b"]}}],
    ["primary", {"width":3,"verbose":"true","upper":"1","fields":"b,a,x"}, {"count":2,"text":"a,b","rows":["a","b"],"settings":{"width":3,"verbose":true,"upper":false,"fields":["b","a","x"]}}],
    ["edge1", {"width":"0","verbose":"1","upper":"1","fields":" b, a ,,x"}, {"count":1,"text":"b","rows":["b"],"settings":{"width":1,"verbose":true,"upper":false,"fields":["b","a","","x"]}}],
    ["edge2", {"width":12,"verbose":"yes","upper":"yes","fields":""}, {"count":0,"text":"","rows":[],"settings":{"width":12,"verbose":false,"upper":false,"fields":[""]}}],
    ["edge3", {"width":"5","verbose":"false","upper":"false","fields":"B,A"}, {"count":0,"text":"","rows":[],"settings":{"width":5,"verbose":false,"upper":false,"fields":["B","A"]}}],
  ],
  'capper': [
    ["unset", {}, {"count":8,"text":"~b,~a,~c,~a,~d,~e,~b,~f","rows":["~b","~a","~c","~a","~d","~e","~b","~f"],"settings":{"depth":8,"skip":[],"suffix":"~","prefix":","}}],
    ["undefined options", null, {"count":8,"text":"~b,~a,~c,~a,~d,~e,~b,~f","rows":["~b","~a","~c","~a","~d","~e","~b","~f"],"settings":{"depth":8,"skip":[],"suffix":"~","prefix":","}}],
    ["primary", {"depth":3,"skip":"b,a,x","suffix":"+","prefix":":"}, {"count":1,"text":"+c","rows":["+c"],"settings":{"depth":3,"skip":["b","a","x"],"suffix":"+","prefix":":"}}],
    ["edge1", {"depth":"0","skip":" b, a ,,x","suffix":"","prefix":""}, {"count":0,"text":"","rows":[],"settings":{"depth":0,"skip":[" b"," a ","x"],"suffix":"","prefix":","}}],
    ["edge2", {"depth":12,"skip":"","suffix":"  s  ","prefix":"  s  "}, {"count":10,"text":"  s  b  s    s  a  s    s  c  s    s  a  s    s  d  s    s  e  s    s  b  s    s  f  s    s  x  s    s  y","rows":["  s  b","  s  a","  s  c","  s  a","  s  d","  s  e","  s  b","  s  f","  s  x","  s  y"],"settings":{"depth":12,"skip":[],"suffix":"  s  ","prefix":"  s  "}}],
    ["edge3", {"depth":"5","skip":"B,A","suffix":"k","prefix":"k"}, {"count":5,"text":"kbkkakkckkakkd","rows":["kb","ka","kc","ka","kd"],"settings":{"depth":5,"skip":["B","A"],"suffix":"k","prefix":"k"}}],
  ],
  'chunker': [
    ["unset", {}, {"count":4,"text":"@b,@a,@a,@b","rows":["@b","@a","@a","@b"],"settings":{"verbose":false,"only":["a","b"],"label":"@","width":4}}],
    ["undefined options", null, {"count":4,"text":"@b,@a,@a,@b","rows":["@b","@a","@a","@b"],"settings":{"verbose":false,"only":["a","b"],"label":"@","width":4}}],
    ["primary", {"verbose":"1","only":"b,a,x","label":"+","width":"6"}, {"count":5,"text":"+b,+a,+a,+b,+x","rows":["+b","+a","+a","+b","+x"],"settings":{"verbose":false,"only":["b","a","x"],"label":"+","width":6}}],
    ["edge1", {"verbose":"1","only":" b, a ,,x","label":"","width":"0"}, {"count":0,"text":"","rows":[],"settings":{"verbose":false,"only":["b","a","","x"],"label":"@","width":0}}],
    ["edge2", {"verbose":"yes","only":"","label":"  s  ","width":12}, {"count":0,"text":"","rows":[],"settings":{"verbose":false,"only":[""],"label":"  s  ","width":12}}],
    ["edge3", {"verbose":"false","only":"B,A","label":"k","width":"5"}, {"count":0,"text":"","rows":[],"settings":{"verbose":false,"only":["B","A"],"label":"k","width":5}}],
  ],
  'clamp-list': [
    ["unset", {}, {"count":9,"text":"x,f,b,e,d,a,c,a,b","rows":["x","f","b","e","d","a","c","a","b"],"settings":{"step":9,"reverse":true,"drop":[],"skip":[]}}],
    ["undefined options", null, {"count":9,"text":"x,f,b,e,d,a,c,a,b","rows":["x","f","b","e","d","a","c","a","b"],"settings":{"step":9,"reverse":true,"drop":[],"skip":[]}}],
    ["primary", {"step":3,"reverse":"true","drop":"b,a,x","skip":"b,a,x"}, {"count":0,"text":"","rows":[],"settings":{"step":3,"reverse":true,"drop":["b","a","x"],"skip":["b","a","x"]}}],
    ["edge1", {"step":"0","reverse":"1","drop":" b, a ,,x","skip":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"step":0,"reverse":false,"drop":["b","a","x"],"skip":[" b"," a ","x"]}}],
    ["edge2", {"step":12,"reverse":"yes","drop":"","skip":""}, {"count":10,"text":"b,a,c,a,d,e,b,f,x,y","rows":["b","a","c","a","d","e","b","f","x","y"],"settings":{"step":12,"reverse":false,"drop":[],"skip":[]}}],
    ["edge3", {"step":"5","reverse":"false","drop":"B,A","skip":"B,A"}, {"count":3,"text":"b,a,a","rows":["b","a","a"],"settings":{"step":5,"reverse":false,"drop":["b","a"],"skip":["B","A"]}}],
  ],
  'collapse': [
    ["unset", {}, {"count":0,"text":"","rows":[],"settings":{"prefix":"@","limit":8,"unique":false,"tags":["b","e"]}}],
    ["undefined options", null, {"count":0,"text":"","rows":[],"settings":{"prefix":"@","limit":8,"unique":false,"tags":["b","e"]}}],
    ["primary", {"prefix":"+","limit":"4","unique":"1","tags":"b,a,x"}, {"count":0,"text":"","rows":[],"settings":{"prefix":"+","limit":4,"unique":false,"tags":["b","a","x"]}}],
    ["edge1", {"prefix":"","limit":"0","unique":"1","tags":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"prefix":"@","limit":0,"unique":false,"tags":["b","a","","x"]}}],
    ["edge2", {"prefix":"  s  ","limit":12,"unique":"yes","tags":""}, {"count":0,"text":"","rows":[],"settings":{"prefix":"  s  ","limit":12,"unique":false,"tags":[""]}}],
    ["edge3", {"prefix":"k","limit":"5","unique":"false","tags":"B,A"}, {"count":0,"text":"","rows":[],"settings":{"prefix":"k","limit":5,"unique":false,"tags":["B","A"]}}],
  ],
  'counter': [
    ["unset", {}, {"count":3,"text":"b+e+b","rows":["b","e","b"],"settings":{"span":10,"upper":false,"only":["b","e"],"suffix":"+"}}],
    ["undefined options", null, {"count":3,"text":"b+e+b","rows":["b","e","b"],"settings":{"span":10,"upper":false,"only":["b","e"],"suffix":"+"}}],
    ["primary", {"span":3,"upper":"true","only":"b,a,x","suffix":":"}, {"count":2,"text":"b:a","rows":["b","a"],"settings":{"span":3,"upper":true,"only":["b","a","x"],"suffix":":"}}],
    ["edge1", {"span":"0","upper":"1","only":" b, a ,,x","suffix":""}, {"count":0,"text":"","rows":[],"settings":{"span":0,"upper":false,"only":["b","a","","x"],"suffix":"+"}}],
    ["edge2", {"span":12,"upper":"yes","only":"","suffix":"  s  "}, {"count":0,"text":"","rows":[],"settings":{"span":12,"upper":false,"only":[""],"suffix":"  s  "}}],
    ["edge3", {"span":"5","upper":"false","only":"B,A","suffix":"k"}, {"count":0,"text":"","rows":[],"settings":{"span":5,"upper":false,"only":["B","A"],"suffix":"k"}}],
  ],
  'crop': [
    ["unset", {}, {"count":0,"text":"","rows":[],"settings":{"limit":6,"step":9,"sorted":true,"label":"*"}}],
    ["undefined options", null, {"count":0,"text":"","rows":[],"settings":{"limit":6,"step":9,"sorted":true,"label":"*"}}],
    ["primary", {"limit":3,"step":"4","sorted":"1","label":"+"}, {"count":0,"text":"","rows":[],"settings":{"limit":3,"step":4,"sorted":false,"label":"+"}}],
    ["edge1", {"limit":"0","step":"0","sorted":"1","label":""}, {"count":0,"text":"","rows":[],"settings":{"limit":0,"step":0,"sorted":false,"label":""}}],
    ["edge2", {"limit":12,"step":12,"sorted":"yes","label":"  s  "}, {"count":0,"text":"","rows":[],"settings":{"limit":12,"step":12,"sorted":false,"label":"s"}}],
    ["edge3", {"limit":"5","step":"5","sorted":"false","label":"k"}, {"count":0,"text":"","rows":[],"settings":{"limit":5,"step":5,"sorted":false,"label":"k"}}],
  ],
  'cycle': [
    ["unset", {}, {"count":2,"text":"B,A","rows":["B","A"],"settings":{"offset":2,"verbose":true,"upper":false,"skip":[]}}],
    ["undefined options", null, {"count":2,"text":"B,A","rows":["B","A"],"settings":{"offset":2,"verbose":true,"upper":false,"skip":[]}}],
    ["primary", {"offset":3,"verbose":"true","upper":"1","skip":"b,a,x"}, {"count":3,"text":"B,A,C","rows":["B","A","C"],"settings":{"offset":3,"verbose":true,"upper":true,"skip":["b","a","x"]}}],
    ["edge1", {"offset":"0","verbose":"1","upper":"1","skip":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"offset":0,"verbose":false,"upper":true,"skip":[" b"," a ","x"]}}],
    ["edge2", {"offset":12,"verbose":"yes","upper":"yes","skip":""}, {"count":10,"text":"b,a,c,a,d,e,b,f,x,y","rows":["b","a","c","a","d","e","b","f","x","y"],"settings":{"offset":12,"verbose":false,"upper":false,"skip":[]}}],
    ["edge3", {"offset":"5","verbose":"false","upper":"false","skip":"B,A"}, {"count":5,"text":"b,a,c,a,d","rows":["b","a","c","a","d"],"settings":{"offset":5,"verbose":false,"upper":false,"skip":["B","A"]}}],
  ],
  'dedupe': [
    ["unset", {}, {"count":7,"text":"~b;~a;~c;~a;~d;~e;~b","rows":["~b","~a","~c","~a","~d","~e","~b"],"settings":{"width":7,"tags":[],"label":"~","suffix":";"}}],
    ["undefined options", null, {"count":7,"text":"~b;~a;~c;~a;~d;~e;~b","rows":["~b","~a","~c","~a","~d","~e","~b"],"settings":{"width":7,"tags":[],"label":"~","suffix":";"}}],
    ["primary", {"width":3,"tags":"b,a,x","label":"+","suffix":":"}, {"count":2,"text":"+b:+a","rows":["+b","+a"],"settings":{"width":3,"tags":["b","a","x"],"label":"+","suffix":":"}}],
    ["edge1", {"width":"0","tags":" b, a ,,x","label":"","suffix":""}, {"count":1,"text":"~b","rows":["~b"],"settings":{"width":1,"tags":["b","a","x"],"label":"~","suffix":""}}],
    ["edge2", {"width":12,"tags":"","label":"  s  ","suffix":"  s  "}, {"count":10,"text":"  s  b  s    s  a  s    s  c  s    s  a  s    s  d  s    s  e  s    s  b  s    s  f  s    s  x  s    s  y","rows":["  s  b","  s  a","  s  c","  s  a","  s  d","  s  e","  s  b","  s  f","  s  x","  s  y"],"settings":{"width":12,"tags":[],"label":"  s  ","suffix":"  s  "}}],
    ["edge3", {"width":"5","tags":"B,A","label":"k","suffix":"k"}, {"count":3,"text":"kbkkakka","rows":["kb","ka","ka"],"settings":{"width":5,"tags":["b","a"],"label":"k","suffix":"k"}}],
  ],
  'digest': [
    ["unset", {}, {"count":3,"text":"b;a;c","rows":["b","a","c"],"settings":{"verbose":false,"fields":[],"joiner":";","offset":3}}],
    ["undefined options", null, {"count":3,"text":"b;a;c","rows":["b","a","c"],"settings":{"verbose":false,"fields":[],"joiner":";","offset":3}}],
    ["primary", {"verbose":"1","fields":"b,a,x","joiner":":","offset":"6"}, {"count":5,"text":"c:d:e:f:y","rows":["c","d","e","f","y"],"settings":{"verbose":true,"fields":["b","a","x"],"joiner":":","offset":6}}],
    ["edge1", {"verbose":"1","fields":" b, a ,,x","joiner":"","offset":"0"}, {"count":1,"text":"b","rows":["b"],"settings":{"verbose":true,"fields":[" b"," a ","x"],"joiner":"","offset":1}}],
    ["edge2", {"verbose":"yes","fields":"","joiner":"  s  ","offset":12}, {"count":10,"text":"b  s  a  s  c  s  a  s  d  s  e  s  b  s  f  s  x  s  y","rows":["b","a","c","a","d","e","b","f","x","y"],"settings":{"verbose":false,"fields":[],"joiner":"  s  ","offset":12}}],
    ["edge3", {"verbose":"false","fields":"B,A","joiner":"k","offset":"5"}, {"count":5,"text":"bkakckakd","rows":["b","a","c","a","d"],"settings":{"verbose":false,"fields":["B","A"],"joiner":"k","offset":5}}],
  ],
  'echo': [
    ["unset", {}, {"count":5,"text":"a,c,a,d,f","rows":["a","c","a","d","f"],"settings":{"retries":8,"reverse":false,"only":["b","e"],"tags":[]}}],
    ["undefined options", null, {"count":5,"text":"a,c,a,d,f","rows":["a","c","a","d","f"],"settings":{"retries":8,"reverse":false,"only":["b","e"],"tags":[]}}],
    ["primary", {"retries":3,"reverse":"true","only":"b,a,x","tags":"b,a,x"}, {"count":0,"text":"","rows":[],"settings":{"retries":3,"reverse":true,"only":["b","a","x"],"tags":["b","a","x"]}}],
    ["edge1", {"retries":"0","reverse":"1","only":" b, a ,,x","tags":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"retries":0,"reverse":true,"only":["b","a","x"],"tags":["b","a","x"]}}],
    ["edge2", {"retries":12,"reverse":"yes","only":"","tags":""}, {"count":10,"text":"B,A,C,A,D,E,B,F,X,Y","rows":["B","A","C","A","D","E","B","F","X","Y"],"settings":{"retries":12,"reverse":true,"only":["b","e"],"tags":[]}}],
    ["edge3", {"retries":"5","reverse":"false","only":"B,A","tags":"B,A"}, {"count":3,"text":"b,a,a","rows":["b","a","a"],"settings":{"retries":5,"reverse":false,"only":["B","A"],"tags":["b","a"]}}],
  ],
  'fold': [
    ["unset", {}, {"count":7,"text":"b;a;c;a;d;e;b","rows":["b","a","c","a","d","e","b"],"settings":{"suffix":";","span":7,"unique":false,"drop":[]}}],
    ["undefined options", null, {"count":7,"text":"b;a;c;a;d;e;b","rows":["b","a","c","a","d","e","b"],"settings":{"suffix":";","span":7,"unique":false,"drop":[]}}],
    ["primary", {"suffix":":","span":"4","unique":"1","drop":"b,a,x"}, {"count":1,"text":"c","rows":["c"],"settings":{"suffix":":","span":4,"unique":true,"drop":["b","a","x"]}}],
    ["edge1", {"suffix":"","span":"0","unique":"1","drop":" b, a ,,x"}, {"count":1,"text":"b","rows":["b"],"settings":{"suffix":"","span":1,"unique":true,"drop":[" b"," a ","x"]}}],
    ["edge2", {"suffix":"  s  ","span":12,"unique":"yes","drop":""}, {"count":10,"text":"b  s  a  s  c  s  a  s  d  s  e  s  b  s  f  s  x  s  y","rows":["b","a","c","a","d","e","b","f","x","y"],"settings":{"suffix":"  s  ","span":12,"unique":false,"drop":[]}}],
    ["edge3", {"suffix":"k","span":"5","unique":"false","drop":"B,A"}, {"count":5,"text":"bkakckakd","rows":["b","a","c","a","d"],"settings":{"suffix":"k","span":5,"unique":false,"drop":["B","A"]}}],
  ],
  'gather': [
    ["unset", {}, {"count":9,"text":"row:b,row:a,row:c,row:a,row:d,row:e,row:b,row:f,row:x","rows":["row:b","row:a","row:c","row:a","row:d","row:e","row:b","row:f","row:x"],"settings":{"max":9,"upper":false,"fields":[],"label":"row:"}}],
    ["undefined options", null, {"count":9,"text":"row:b,row:a,row:c,row:a,row:d,row:e,row:b,row:f,row:x","rows":["row:b","row:a","row:c","row:a","row:d","row:e","row:b","row:f","row:x"],"settings":{"max":9,"upper":false,"fields":[],"label":"row:"}}],
    ["primary", {"max":3,"upper":"true","fields":"b,a,x","label":"+"}, {"count":1,"text":"+c","rows":["+c"],"settings":{"max":3,"upper":true,"fields":["b","a","x"],"label":"+"}}],
    ["edge1", {"max":"0","upper":"1","fields":" b, a ,,x","label":""}, {"count":1,"text":"b","rows":["b"],"settings":{"max":1,"upper":true,"fields":[" b"," a ","x"],"label":""}}],
    ["edge2", {"max":12,"upper":"yes","fields":"","label":"  s  "}, {"count":10,"text":"  s  b,  s  a,  s  c,  s  a,  s  d,  s  e,  s  b,  s  f,  s  x,  s  y","rows":["  s  b","  s  a","  s  c","  s  a","  s  d","  s  e","  s  b","  s  f","  s  x","  s  y"],"settings":{"max":12,"upper":false,"fields":[],"label":"  s  "}}],
    ["edge3", {"max":"5","upper":"false","fields":"B,A","label":"k"}, {"count":5,"text":"kb,ka,kc,ka,kd","rows":["kb","ka","kc","ka","kd"],"settings":{"max":5,"upper":false,"fields":["B","A"],"label":"k"}}],
  ],
  'group': [
    ["unset", {}, {"count":0,"text":"","rows":[],"settings":{"span":5,"retries":8,"sorted":false,"joiner":","}}],
    ["undefined options", null, {"count":0,"text":"","rows":[],"settings":{"span":5,"retries":8,"sorted":false,"joiner":","}}],
    ["primary", {"span":3,"retries":"4","sorted":"1","joiner":":"}, {"count":0,"text":"","rows":[],"settings":{"span":3,"retries":4,"sorted":true,"joiner":":"}}],
    ["edge1", {"span":"0","retries":"0","sorted":"1","joiner":""}, {"count":0,"text":"","rows":[],"settings":{"span":0,"retries":0,"sorted":true,"joiner":","}}],
    ["edge2", {"span":12,"retries":12,"sorted":"yes","joiner":"  s  "}, {"count":0,"text":"","rows":[],"settings":{"span":12,"retries":12,"sorted":true,"joiner":"  s  "}}],
    ["edge3", {"span":"5","retries":"5","sorted":"false","joiner":"k"}, {"count":0,"text":"","rows":[],"settings":{"span":5,"retries":5,"sorted":false,"joiner":"k"}}],
  ],
  'head': [
    ["unset", {}, {"count":10,"text":"y,x,f,b,e,d,a,c,a,b","rows":["y","x","f","b","e","d","a","c","a","b"],"settings":{"limit":10,"verbose":false,"upper":true,"tags":[]}}],
    ["undefined options", null, {"count":10,"text":"y,x,f,b,e,d,a,c,a,b","rows":["y","x","f","b","e","d","a","c","a","b"],"settings":{"limit":10,"verbose":false,"upper":true,"tags":[]}}],
    ["primary", {"limit":3,"verbose":"true","upper":"1","tags":"b,a,x"}, {"count":2,"text":"b,a","rows":["b","a"],"settings":{"limit":3,"verbose":true,"upper":false,"tags":["b","a","x"]}}],
    ["edge1", {"limit":"0","verbose":"1","upper":"1","tags":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"limit":0,"verbose":true,"upper":false,"tags":["b","a","x"]}}],
    ["edge2", {"limit":12,"verbose":"yes","upper":"yes","tags":""}, {"count":8,"text":"b,a,c,d,e,f,x,y","rows":["b","a","c","d","e","f","x","y"],"settings":{"limit":12,"verbose":true,"upper":false,"tags":[]}}],
    ["edge3", {"limit":"5","verbose":"false","upper":"false","tags":"B,A"}, {"count":3,"text":"b,a,a","rows":["b","a","a"],"settings":{"limit":5,"verbose":false,"upper":false,"tags":["b","a"]}}],
  ],
  'index': [
    ["unset", {}, {"count":6,"text":"~b | ~a | ~c | ~a | ~d | ~e","rows":["~b","~a","~c","~a","~d","~e"],"settings":{"offset":6,"drop":["x","y"],"joiner":"~","label":" | "}}],
    ["undefined options", null, {"count":6,"text":"~b | ~a | ~c | ~a | ~d | ~e","rows":["~b","~a","~c","~a","~d","~e"],"settings":{"offset":6,"drop":["x","y"],"joiner":"~","label":" | "}}],
    ["primary", {"offset":3,"drop":"b,a,x","joiner":"+","label":":"}, {"count":1,"text":"+c","rows":["+c"],"settings":{"offset":3,"drop":["b","a","x"],"joiner":"+","label":":"}}],
    ["edge1", {"offset":"0","drop":" b, a ,,x","joiner":"","label":""}, {"count":0,"text":"","rows":[],"settings":{"offset":0,"drop":["b","a","x"],"joiner":"","label":" | "}}],
    ["edge2", {"offset":12,"drop":"","joiner":"  s  ","label":"  s  "}, {"count":8,"text":"sb  s  sa  s  sc  s  sa  s  sd  s  se  s  sb  s  sf","rows":["sb","sa","sc","sa","sd","se","sb","sf"],"settings":{"offset":12,"drop":["x","y"],"joiner":"s","label":"  s  "}}],
    ["edge3", {"offset":"5","drop":"B,A","joiner":"k","label":"k"}, {"count":5,"text":"kbkkakkckkakkd","rows":["kb","ka","kc","ka","kd"],"settings":{"offset":5,"drop":["B","A"],"joiner":"k","label":"k"}}],
  ],
  'join': [
    ["unset", {}, {"count":2,"text":"@y,@x","rows":["@y","@x"],"settings":{"verbose":true,"skip":[],"mode":"@","limit":2}}],
    ["undefined options", null, {"count":2,"text":"@y,@x","rows":["@y","@x"],"settings":{"verbose":true,"skip":[],"mode":"@","limit":2}}],
    ["primary", {"verbose":"1","skip":"b,a,x","mode":"+","limit":"6"}, {"count":5,"text":"+b,+a,+a,+b,+x","rows":["+b","+a","+a","+b","+x"],"settings":{"verbose":false,"skip":["b","a","x"],"mode":"+","limit":6}}],
    ["edge1", {"verbose":"1","skip":" b, a ,,x","mode":"","limit":"0"}, {"count":0,"text":"","rows":[],"settings":{"verbose":false,"skip":["b","a","x"],"mode":"@","limit":0}}],
    ["edge2", {"verbose":"yes","skip":"","mode":"  s  ","limit":12}, {"count":10,"text":"  s  b,  s  a,  s  c,  s  a,  s  d,  s  e,  s  b,  s  f,  s  x,  s  y","rows":["  s  b","  s  a","  s  c","  s  a","  s  d","  s  e","  s  b","  s  f","  s  x","  s  y"],"settings":{"verbose":false,"skip":[],"mode":"  s  ","limit":12}}],
    ["edge3", {"verbose":"false","skip":"B,A","mode":"k","limit":"5"}, {"count":4,"text":"kb,ka,ka,kb","rows":["kb","ka","ka","kb"],"settings":{"verbose":false,"skip":["b","a"],"mode":"k","limit":5}}],
  ],
  'keep': [
    ["unset", {}, {"count":2,"text":"c,d","rows":["c","d"],"settings":{"depth":7,"reverse":false,"fields":["c","d"],"drop":["e","f"]}}],
    ["undefined options", null, {"count":2,"text":"c,d","rows":["c","d"],"settings":{"depth":7,"reverse":false,"fields":["c","d"],"drop":["e","f"]}}],
    ["primary", {"depth":3,"reverse":"true","fields":"b,a,x","drop":"b,a,x"}, {"count":0,"text":"","rows":[],"settings":{"depth":3,"reverse":true,"fields":["b","a","x"],"drop":["b","a","x"]}}],
    ["edge1", {"depth":"0","reverse":"1","fields":" b, a ,,x","drop":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"depth":0,"reverse":false,"fields":["b","a","","x"],"drop":["b","a","x"]}}],
    ["edge2", {"depth":12,"reverse":"yes","fields":"","drop":""}, {"count":0,"text":"","rows":[],"settings":{"depth":12,"reverse":false,"fields":[""],"drop":["e","f"]}}],
    ["edge3", {"depth":"5","reverse":"false","fields":"B,A","drop":"B,A"}, {"count":0,"text":"","rows":[],"settings":{"depth":5,"reverse":false,"fields":["B","A"],"drop":["B","A"]}}],
  ],
  'label': [
    ["unset", {}, {"count":6,"text":"@B,@A,@C,@A,@D,@E","rows":["@B","@A","@C","@A","@D","@E"],"settings":{"label":"@","max":6,"unique":true,"only":[]}}],
    ["undefined options", null, {"count":6,"text":"@B,@A,@C,@A,@D,@E","rows":["@B","@A","@C","@A","@D","@E"],"settings":{"label":"@","max":6,"unique":true,"only":[]}}],
    ["primary", {"label":"+","max":"4","unique":"1","only":"b,a,x"}, {"count":0,"text":"","rows":[],"settings":{"label":"+","max":4,"unique":false,"only":["b","a","x"]}}],
    ["edge1", {"label":"","max":"0","unique":"1","only":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"label":"@","max":0,"unique":false,"only":["b","a","x"]}}],
    ["edge2", {"label":"  s  ","max":12,"unique":"yes","only":""}, {"count":10,"text":"  s  b,  s  a,  s  c,  s  a,  s  d,  s  e,  s  b,  s  f,  s  x,  s  y","rows":["  s  b","  s  a","  s  c","  s  a","  s  d","  s  e","  s  b","  s  f","  s  x","  s  y"],"settings":{"label":"  s  ","max":12,"unique":false,"only":[]}}],
    ["edge3", {"label":"k","max":"5","unique":"false","only":"B,A"}, {"count":0,"text":"","rows":[],"settings":{"label":"k","max":5,"unique":false,"only":["b","a"]}}],
  ],
  'merge': [
    ["unset", {}, {"count":8,"text":"B,A,C,A,D,E,B,F","rows":["B","A","C","A","D","E","B","F"],"settings":{"step":8,"upper":true,"skip":[],"joiner":","}}],
    ["undefined options", null, {"count":8,"text":"B,A,C,A,D,E,B,F","rows":["B","A","C","A","D","E","B","F"],"settings":{"step":8,"upper":true,"skip":[],"joiner":","}}],
    ["primary", {"step":3,"upper":"true","skip":"b,a,x","joiner":":"}, {"count":0,"text":"","rows":[],"settings":{"step":3,"upper":true,"skip":["b","a","x"],"joiner":":"}}],
    ["edge1", {"step":"0","upper":"1","skip":" b, a ,,x","joiner":""}, {"count":0,"text":"","rows":[],"settings":{"step":0,"upper":false,"skip":["b","a","x"],"joiner":","}}],
    ["edge2", {"step":12,"upper":"yes","skip":"","joiner":"  s  "}, {"count":10,"text":"b  s  a  s  c  s  a  s  d  s  e  s  b  s  f  s  x  s  y","rows":["b","a","c","a","d","e","b","f","x","y"],"settings":{"step":12,"upper":false,"skip":[],"joiner":"  s  "}}],
    ["edge3", {"step":"5","upper":"false","skip":"B,A","joiner":"k"}, {"count":3,"text":"bkaka","rows":["b","a","a"],"settings":{"step":5,"upper":false,"skip":["b","a"],"joiner":"k"}}],
  ],
  'notch': [
    ["unset", {}, {"count":0,"text":"","rows":[],"settings":{"max":4,"depth":7,"sorted":false,"mode":"* "}}],
    ["undefined options", null, {"count":0,"text":"","rows":[],"settings":{"max":4,"depth":7,"sorted":false,"mode":"* "}}],
    ["primary", {"max":3,"depth":"4","sorted":"1","mode":"+"}, {"count":0,"text":"","rows":[],"settings":{"max":3,"depth":4,"sorted":false,"mode":"+"}}],
    ["edge1", {"max":"0","depth":"0","sorted":"1","mode":""}, {"count":1,"text":"b","rows":["b"],"settings":{"max":1,"depth":0,"sorted":false,"mode":""}}],
    ["edge2", {"max":12,"depth":12,"sorted":"yes","mode":"  s  "}, {"count":0,"text":"","rows":[],"settings":{"max":12,"depth":12,"sorted":false,"mode":"  s  "}}],
    ["edge3", {"max":"5","depth":"5","sorted":"false","mode":"k"}, {"count":0,"text":"","rows":[],"settings":{"max":5,"depth":5,"sorted":false,"mode":"k"}}],
  ],
  'order': [
    ["unset", {}, {"count":7,"text":"b,a,a,e,b,f,x","rows":["b","a","a","e","b","f","x"],"settings":{"span":9,"verbose":false,"upper":false,"drop":["c","d"]}}],
    ["undefined options", null, {"count":7,"text":"b,a,a,e,b,f,x","rows":["b","a","a","e","b","f","x"],"settings":{"span":9,"verbose":false,"upper":false,"drop":["c","d"]}}],
    ["primary", {"span":3,"verbose":"true","upper":"1","drop":"b,a,x"}, {"count":3,"text":"C,A,B","rows":["C","A","B"],"settings":{"span":3,"verbose":true,"upper":true,"drop":["b","a","x"]}}],
    ["edge1", {"span":"0","verbose":"1","upper":"1","drop":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"span":0,"verbose":false,"upper":true,"drop":["b","a","x"]}}],
    ["edge2", {"span":12,"verbose":"yes","upper":"yes","drop":""}, {"count":10,"text":"B,A,C,A,D,E,B,F,X,Y","rows":["B","A","C","A","D","E","B","F","X","Y"],"settings":{"span":12,"verbose":false,"upper":true,"drop":["c","d"]}}],
    ["edge3", {"span":"5","verbose":"false","upper":"false","drop":"B,A"}, {"count":5,"text":"b,a,c,a,d","rows":["b","a","c","a","d"],"settings":{"span":5,"verbose":false,"upper":false,"drop":["B","A"]}}],
  ],
  'pad': [
    ["unset", {}, {"count":3,"text":"~b/~a/~a","rows":["~b","~a","~a"],"settings":{"limit":5,"only":["a","b"],"mode":"~","joiner":"/"}}],
    ["undefined options", null, {"count":3,"text":"~b/~a/~a","rows":["~b","~a","~a"],"settings":{"limit":5,"only":["a","b"],"mode":"~","joiner":"/"}}],
    ["primary", {"limit":3,"only":"b,a,x","mode":"+","joiner":":"}, {"count":2,"text":"+b:+a","rows":["+b","+a"],"settings":{"limit":3,"only":["b","a","x"],"mode":"+","joiner":":"}}],
    ["edge1", {"limit":"0","only":" b, a ,,x","mode":"","joiner":""}, {"count":0,"text":"","rows":[],"settings":{"limit":0,"only":["b","a","","x"],"mode":"~","joiner":""}}],
    ["edge2", {"limit":12,"only":"","mode":"  s  ","joiner":"  s  "}, {"count":0,"text":"","rows":[],"settings":{"limit":12,"only":[""],"mode":"  s  ","joiner":"s"}}],
    ["edge3", {"limit":"5","only":"B,A","mode":"k","joiner":"k"}, {"count":0,"text":"","rows":[],"settings":{"limit":5,"only":["B","A"],"mode":"k","joiner":"k"}}],
  ],
  'quota': [
    ["unset", {}, {"count":8,"text":"b/a/a/e/b/f/x/y","rows":["b","a","a","e","b","f","x","y"],"settings":{"verbose":false,"tags":["c","d"],"title":"/","span":10}}],
    ["undefined options", null, {"count":8,"text":"b/a/a/e/b/f/x/y","rows":["b","a","a","e","b","f","x","y"],"settings":{"verbose":false,"tags":["c","d"],"title":"/","span":10}}],
    ["primary", {"verbose":"1","tags":"b,a,x","title":":","span":"6"}, {"count":6,"text":"B:A:C:A:D:E","rows":["B","A","C","A","D","E"],"settings":{"verbose":true,"tags":["b","a","x"],"title":":","span":6}}],
    ["edge1", {"verbose":"1","tags":" b, a ,,x","title":"","span":"0"}, {"count":0,"text":"","rows":[],"settings":{"verbose":true,"tags":["b","a","x"],"title":"","span":0}}],
    ["edge2", {"verbose":"yes","tags":"","title":"  s  ","span":12}, {"count":10,"text":"BsAsCsAsDsEsBsFsXsY","rows":["B","A","C","A","D","E","B","F","X","Y"],"settings":{"verbose":true,"tags":["c","d"],"title":"s","span":12}}],
    ["edge3", {"verbose":"false","tags":"B,A","title":"k","span":"5"}, {"count":5,"text":"bkakckakd","rows":["b","a","c","a","d"],"settings":{"verbose":false,"tags":["B","A"],"title":"k","span":5}}],
  ],
  'rank': [
    ["unset", {}, {"count":2,"text":"b,e","rows":["b","e"],"settings":{"width":6,"reverse":false,"skip":[],"only":["b","e"]}}],
    ["undefined options", null, {"count":2,"text":"b,e","rows":["b","e"],"settings":{"width":6,"reverse":false,"skip":[],"only":["b","e"]}}],
    ["primary", {"width":3,"reverse":"true","skip":"b,a,x","only":"b,a,x"}, {"count":0,"text":"","rows":[],"settings":{"width":3,"reverse":true,"skip":["b","a","x"],"only":["b","a","x"]}}],
    ["edge1", {"width":"0","reverse":"1","skip":" b, a ,,x","only":" b, a ,,x"}, {"count":1,"text":"b","rows":["b"],"settings":{"width":1,"reverse":true,"skip":[" b"," a ","x"],"only":["b","a","","x"]}}],
    ["edge2", {"width":12,"reverse":"yes","skip":"","only":""}, {"count":0,"text":"","rows":[],"settings":{"width":12,"reverse":false,"skip":[],"only":[""]}}],
    ["edge3", {"width":"5","reverse":"false","skip":"B,A","only":"B,A"}, {"count":0,"text":"","rows":[],"settings":{"width":5,"reverse":false,"skip":["B","A"],"only":["B","A"]}}],
  ],
  'sample': [
    ["unset", {}, {"count":2,"text":"c/d","rows":["c","d"],"settings":{"joiner":"/","step":5,"unique":false,"fields":["a","b"]}}],
    ["undefined options", null, {"count":2,"text":"c/d","rows":["c","d"],"settings":{"joiner":"/","step":5,"unique":false,"fields":["a","b"]}}],
    ["primary", {"joiner":":","step":"4","unique":"1","fields":"b,a,x"}, {"count":1,"text":"c","rows":["c"],"settings":{"joiner":":","step":4,"unique":true,"fields":["b","a","x"]}}],
    ["edge1", {"joiner":"","step":"0","unique":"1","fields":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"joiner":"","step":0,"unique":true,"fields":["b","a","x"]}}],
    ["edge2", {"joiner":"  s  ","step":12,"unique":"yes","fields":""}, {"count":6,"text":"csdsesfsxsy","rows":["c","d","e","f","x","y"],"settings":{"joiner":"s","step":12,"unique":true,"fields":["a","b"]}}],
    ["edge3", {"joiner":"k","step":"5","unique":"false","fields":"B,A"}, {"count":5,"text":"bkakckakd","rows":["b","a","c","a","d"],"settings":{"joiner":"k","step":5,"unique":false,"fields":["B","A"]}}],
  ],
  'scan': [
    ["unset", {}, {"count":3,"text":"row:c,row:d,row:e","rows":["row:c","row:d","row:e"],"settings":{"retries":7,"upper":false,"tags":["a","b"],"mode":"row:"}}],
    ["undefined options", null, {"count":3,"text":"row:c,row:d,row:e","rows":["row:c","row:d","row:e"],"settings":{"retries":7,"upper":false,"tags":["a","b"],"mode":"row:"}}],
    ["primary", {"retries":3,"upper":"true","tags":"b,a,x","mode":"+"}, {"count":1,"text":"+c","rows":["+c"],"settings":{"retries":3,"upper":true,"tags":["b","a","x"],"mode":"+"}}],
    ["edge1", {"retries":"0","upper":"1","tags":" b, a ,,x","mode":""}, {"count":0,"text":"","rows":[],"settings":{"retries":0,"upper":true,"tags":["b","a","x"],"mode":""}}],
    ["edge2", {"retries":12,"upper":"yes","tags":"","mode":"  s  "}, {"count":6,"text":"sc,sd,se,sf,sx,sy","rows":["sc","sd","se","sf","sx","sy"],"settings":{"retries":12,"upper":true,"tags":["a","b"],"mode":"s"}}],
    ["edge3", {"retries":"5","upper":"false","tags":"B,A","mode":"k"}, {"count":5,"text":"kb,ka,kc,ka,kd","rows":["kb","ka","kc","ka","kd"],"settings":{"retries":5,"upper":false,"tags":["B","A"],"mode":"k"}}],
  ],
  'shift': [
    ["unset", {}, {"count":0,"text":"","rows":[],"settings":{"step":3,"width":6,"sorted":false,"title":" | "}}],
    ["undefined options", null, {"count":0,"text":"","rows":[],"settings":{"step":3,"width":6,"sorted":false,"title":" | "}}],
    ["primary", {"step":3,"width":"4","sorted":"1","title":":"}, {"count":0,"text":"","rows":[],"settings":{"step":3,"width":4,"sorted":true,"title":":"}}],
    ["edge1", {"step":"0","width":"0","sorted":"1","title":""}, {"count":0,"text":"","rows":[],"settings":{"step":0,"width":1,"sorted":true,"title":" | "}}],
    ["edge2", {"step":12,"width":12,"sorted":"yes","title":"  s  "}, {"count":0,"text":"","rows":[],"settings":{"step":12,"width":12,"sorted":false,"title":"  s  "}}],
    ["edge3", {"step":"5","width":"5","sorted":"false","title":"k"}, {"count":0,"text":"","rows":[],"settings":{"step":5,"width":5,"sorted":false,"title":"k"}}],
  ],
  'sift': [
    ["unset", {}, {"count":0,"text":"","rows":[],"settings":{"max":8,"verbose":false,"upper":false,"only":["x","y"]}}],
    ["undefined options", null, {"count":0,"text":"","rows":[],"settings":{"max":8,"verbose":false,"upper":false,"only":["x","y"]}}],
    ["primary", {"max":3,"verbose":"true","upper":"1","only":"b,a,x"}, {"count":0,"text":"","rows":[],"settings":{"max":3,"verbose":true,"upper":false,"only":["b","a","x"]}}],
    ["edge1", {"max":"0","verbose":"1","upper":"1","only":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"max":1,"verbose":true,"upper":false,"only":["b","a","","x"]}}],
    ["edge2", {"max":12,"verbose":"yes","upper":"yes","only":""}, {"count":0,"text":"","rows":[],"settings":{"max":12,"verbose":false,"upper":false,"only":[""]}}],
    ["edge3", {"max":"5","verbose":"false","upper":"false","only":"B,A"}, {"count":0,"text":"","rows":[],"settings":{"max":5,"verbose":false,"upper":false,"only":["B","A"]}}],
  ],
  'skim': [
    ["unset", {}, {"count":4,"text":"~b+~a+~c+~a","rows":["~b","~a","~c","~a"],"settings":{"span":4,"fields":[],"title":"~","mode":"+"}}],
    ["undefined options", null, {"count":4,"text":"~b+~a+~c+~a","rows":["~b","~a","~c","~a"],"settings":{"span":4,"fields":[],"title":"~","mode":"+"}}],
    ["primary", {"span":3,"fields":"b,a,x","title":"+","mode":":"}, {"count":1,"text":"+c","rows":["+c"],"settings":{"span":3,"fields":["b","a","x"],"title":"+","mode":":"}}],
    ["edge1", {"span":"0","fields":" b, a ,,x","title":"","mode":""}, {"count":0,"text":"","rows":[],"settings":{"span":0,"fields":[" b"," a ","x"],"title":"","mode":"+"}}],
    ["edge2", {"span":12,"fields":"","title":"  s  ","mode":"  s  "}, {"count":10,"text":"  s  b  s    s  a  s    s  c  s    s  a  s    s  d  s    s  e  s    s  b  s    s  f  s    s  x  s    s  y","rows":["  s  b","  s  a","  s  c","  s  a","  s  d","  s  e","  s  b","  s  f","  s  x","  s  y"],"settings":{"span":12,"fields":[],"title":"  s  ","mode":"  s  "}}],
    ["edge3", {"span":"5","fields":"B,A","title":"k","mode":"k"}, {"count":5,"text":"kbkkakkckkakkd","rows":["kb","ka","kc","ka","kd"],"settings":{"span":5,"fields":["B","A"],"title":"k","mode":"k"}}],
  ],
  'sort-by': [
    ["unset", {}, {"count":2,"text":"@x,@y","rows":["@x","@y"],"settings":{"verbose":false,"drop":["x","y"],"prefix":"@","max":9}}],
    ["undefined options", null, {"count":2,"text":"@x,@y","rows":["@x","@y"],"settings":{"verbose":false,"drop":["x","y"],"prefix":"@","max":9}}],
    ["primary", {"verbose":"1","drop":"b,a,x","prefix":"+","max":"6"}, {"count":5,"text":"+b,+a,+a,+b,+x","rows":["+b","+a","+a","+b","+x"],"settings":{"verbose":false,"drop":["b","a","x"],"prefix":"+","max":6}}],
    ["edge1", {"verbose":"1","drop":" b, a ,,x","prefix":"","max":"0"}, {"count":0,"text":"","rows":[],"settings":{"verbose":false,"drop":["b","a","","x"],"prefix":"@","max":0}}],
    ["edge2", {"verbose":"yes","drop":"","prefix":"  s  ","max":12}, {"count":0,"text":"","rows":[],"settings":{"verbose":false,"drop":[""],"prefix":"  s  ","max":12}}],
    ["edge3", {"verbose":"false","drop":"B,A","prefix":"k","max":"5"}, {"count":0,"text":"","rows":[],"settings":{"verbose":false,"drop":["B","A"],"prefix":"k","max":5}}],
  ],
  'spread': [
    ["unset", {}, {"count":5,"text":"B,A,C,A,D","rows":["B","A","C","A","D"],"settings":{"offset":5,"reverse":true,"tags":[],"fields":[]}}],
    ["undefined options", null, {"count":5,"text":"B,A,C,A,D","rows":["B","A","C","A","D"],"settings":{"offset":5,"reverse":true,"tags":[],"fields":[]}}],
    ["primary", {"offset":3,"reverse":"true","tags":"b,a,x","fields":"b,a,x"}, {"count":0,"text":"","rows":[],"settings":{"offset":3,"reverse":true,"tags":["b","a","x"],"fields":["b","a","x"]}}],
    ["edge1", {"offset":"0","reverse":"1","tags":" b, a ,,x","fields":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"offset":0,"reverse":false,"tags":["b","a","x"],"fields":[" b"," a ","x"]}}],
    ["edge2", {"offset":12,"reverse":"yes","tags":"","fields":""}, {"count":10,"text":"b,a,c,a,d,e,b,f,x,y","rows":["b","a","c","a","d","e","b","f","x","y"],"settings":{"offset":12,"reverse":false,"tags":[],"fields":[]}}],
    ["edge3", {"offset":"5","reverse":"false","tags":"B,A","fields":"B,A"}, {"count":3,"text":"b,a,a","rows":["b","a","a"],"settings":{"offset":5,"reverse":false,"tags":["b","a"],"fields":["B","A"]}}],
  ],
  'tally': [
    ["unset", {}, {"count":0,"text":"","rows":[],"settings":{"mode":"@","retries":4,"unique":false,"skip":["e","f"]}}],
    ["undefined options", null, {"count":0,"text":"","rows":[],"settings":{"mode":"@","retries":4,"unique":false,"skip":["e","f"]}}],
    ["primary", {"mode":"+","retries":"4","unique":"1","skip":"b,a,x"}, {"count":0,"text":"","rows":[],"settings":{"mode":"+","retries":4,"unique":false,"skip":["b","a","x"]}}],
    ["edge1", {"mode":"","retries":"0","unique":"1","skip":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"mode":"@","retries":0,"unique":false,"skip":["b","a","","x"]}}],
    ["edge2", {"mode":"  s  ","retries":12,"unique":"yes","skip":""}, {"count":0,"text":"","rows":[],"settings":{"mode":"  s  ","retries":12,"unique":false,"skip":[""]}}],
    ["edge3", {"mode":"k","retries":"5","unique":"false","skip":"B,A"}, {"count":0,"text":"","rows":[],"settings":{"mode":"k","retries":5,"unique":false,"skip":["B","A"]}}],
  ],
  'tidy': [
    ["unset", {}, {"count":1,"text":"e","rows":["e"],"settings":{"depth":6,"upper":false,"drop":["e","f"],"title":" | "}}],
    ["undefined options", null, {"count":1,"text":"e","rows":["e"],"settings":{"depth":6,"upper":false,"drop":["e","f"],"title":" | "}}],
    ["primary", {"depth":3,"upper":"true","drop":"b,a,x","title":":"}, {"count":2,"text":"a:b","rows":["a","b"],"settings":{"depth":3,"upper":true,"drop":["b","a","x"],"title":":"}}],
    ["edge1", {"depth":"0","upper":"1","drop":" b, a ,,x","title":""}, {"count":0,"text":"","rows":[],"settings":{"depth":0,"upper":false,"drop":["b","a","","x"],"title":" | "}}],
    ["edge2", {"depth":12,"upper":"yes","drop":"","title":"  s  "}, {"count":0,"text":"","rows":[],"settings":{"depth":12,"upper":false,"drop":[""],"title":"  s  "}}],
    ["edge3", {"depth":"5","upper":"false","drop":"B,A","title":"k"}, {"count":0,"text":"","rows":[],"settings":{"depth":5,"upper":false,"drop":["B","A"],"title":"k"}}],
  ],
  'trim-rows': [
    ["unset", {}, {"count":0,"text":"","rows":[],"settings":{"retries":2,"offset":5,"sorted":true,"prefix":"*"}}],
    ["undefined options", null, {"count":0,"text":"","rows":[],"settings":{"retries":2,"offset":5,"sorted":true,"prefix":"*"}}],
    ["primary", {"retries":3,"offset":"4","sorted":"1","prefix":"+"}, {"count":0,"text":"","rows":[],"settings":{"retries":3,"offset":4,"sorted":false,"prefix":"+"}}],
    ["edge1", {"retries":"0","offset":"0","sorted":"1","prefix":""}, {"count":0,"text":"","rows":[],"settings":{"retries":0,"offset":0,"sorted":false,"prefix":""}}],
    ["edge2", {"retries":12,"offset":12,"sorted":"yes","prefix":"  s  "}, {"count":0,"text":"","rows":[],"settings":{"retries":12,"offset":12,"sorted":false,"prefix":"s"}}],
    ["edge3", {"retries":"5","offset":"5","sorted":"false","prefix":"k"}, {"count":0,"text":"","rows":[],"settings":{"retries":5,"offset":5,"sorted":false,"prefix":"k"}}],
  ],
  'unwrap': [
    ["unset", {}, {"count":5,"text":"b,a,c,d,e","rows":["b","a","c","d","e"],"settings":{"step":7,"verbose":true,"upper":false,"fields":[]}}],
    ["undefined options", null, {"count":5,"text":"b,a,c,d,e","rows":["b","a","c","d","e"],"settings":{"step":7,"verbose":true,"upper":false,"fields":[]}}],
    ["primary", {"step":3,"verbose":"true","upper":"1","fields":"b,a,x"}, {"count":1,"text":"c","rows":["c"],"settings":{"step":3,"verbose":true,"upper":true,"fields":["b","a","x"]}}],
    ["edge1", {"step":"0","verbose":"1","upper":"1","fields":" b, a ,,x"}, {"count":0,"text":"","rows":[],"settings":{"step":0,"verbose":false,"upper":true,"fields":[" b"," a ","x"]}}],
    ["edge2", {"step":12,"verbose":"yes","upper":"yes","fields":""}, {"count":10,"text":"b,a,c,a,d,e,b,f,x,y","rows":["b","a","c","a","d","e","b","f","x","y"],"settings":{"step":12,"verbose":false,"upper":false,"fields":[]}}],
    ["edge3", {"step":"5","verbose":"false","upper":"false","fields":"B,A"}, {"count":5,"text":"b,a,c,a,d","rows":["b","a","c","a","d"],"settings":{"step":5,"verbose":false,"upper":false,"fields":["B","A"]}}],
  ],
  'window': [
    ["unset", {}, {"count":3,"text":"~b ~a ~c","rows":["~b","~a","~c"],"settings":{"max":3,"skip":[],"prefix":"~","title":" "}}],
    ["undefined options", null, {"count":3,"text":"~b ~a ~c","rows":["~b","~a","~c"],"settings":{"max":3,"skip":[],"prefix":"~","title":" "}}],
    ["primary", {"max":3,"skip":"b,a,x","prefix":"+","title":":"}, {"count":2,"text":"+b:+a","rows":["+b","+a"],"settings":{"max":3,"skip":["b","a","x"],"prefix":"+","title":":"}}],
    ["edge1", {"max":"0","skip":" b, a ,,x","prefix":"","title":""}, {"count":1,"text":"~b","rows":["~b"],"settings":{"max":1,"skip":["b","a","x"],"prefix":"~","title":""}}],
    ["edge2", {"max":12,"skip":"","prefix":"  s  ","title":"  s  "}, {"count":10,"text":"  s  b  s    s  a  s    s  c  s    s  a  s    s  d  s    s  e  s    s  b  s    s  f  s    s  x  s    s  y","rows":["  s  b","  s  a","  s  c","  s  a","  s  d","  s  e","  s  b","  s  f","  s  x","  s  y"],"settings":{"max":12,"skip":[],"prefix":"  s  ","title":"  s  "}}],
    ["edge3", {"max":"5","skip":"B,A","prefix":"k","title":"k"}, {"count":3,"text":"kbkkakka","rows":["kb","ka","ka"],"settings":{"max":5,"skip":["b","a"],"prefix":"k","title":"k"}}],
  ],
  'zip-up': [
    ["unset", {}, {"count":8,"text":"b a c a d e b f","rows":["b","a","c","a","d","e","b","f"],"settings":{"verbose":false,"only":[],"suffix":" ","step":8}}],
    ["undefined options", null, {"count":8,"text":"b a c a d e b f","rows":["b","a","c","a","d","e","b","f"],"settings":{"verbose":false,"only":[],"suffix":" ","step":8}}],
    ["primary", {"verbose":"1","only":"b,a,x","suffix":":","step":"6"}, {"count":5,"text":"y:f:e:d:c","rows":["y","f","e","d","c"],"settings":{"verbose":true,"only":["b","a","x"],"suffix":":","step":6}}],
    ["edge1", {"verbose":"1","only":" b, a ,,x","suffix":"","step":"0"}, {"count":1,"text":"y","rows":["y"],"settings":{"verbose":true,"only":[" b"," a ","x"],"suffix":"","step":1}}],
    ["edge2", {"verbose":"yes","only":"","suffix":"  s  ","step":12}, {"count":10,"text":"b  s  a  s  c  s  a  s  d  s  e  s  b  s  f  s  x  s  y","rows":["b","a","c","a","d","e","b","f","x","y"],"settings":{"verbose":false,"only":[],"suffix":"  s  ","step":12}}],
    ["edge3", {"verbose":"false","only":"B,A","suffix":"k","step":"5"}, {"count":5,"text":"bkakckakd","rows":["b","a","c","a","d"],"settings":{"verbose":false,"only":["B","A"],"suffix":"k","step":5}}],
  ],
};

test('the typed option helpers are exported from src/options.js next to readOption', async () => {
  const options = await load('src/options.js');
  for (const name of ['readOption', 'getNumber', 'getBool', 'getList', 'getString']) {
    assert.equal(typeof options[name], 'function', name + ' is exported');
  }
});

test('the typed helpers read a set option and fall back for an unset one', async () => {
  const { getNumber, getBool, getList, getString } = await load('src/options.js');
  assert.equal(getNumber({ n: '7' }, 'n', 3), 7);
  assert.equal(getNumber({}, 'n', 3), 3);
  assert.equal(getBool({ b: 'true' }, 'b'), true);
  assert.equal(getBool({}, 'b'), false);
  assert.deepEqual(getList({ l: 'a,b' }, 'l'), ['a', 'b']);
  assert.deepEqual(getList({}, 'l'), []);
  assert.equal(getString({ s: 'x' }, 's', 'f'), 'x');
  assert.equal(getString({}, 's', 'f'), 'f');
});

for (const [name, cases] of Object.entries(CASES)) {
  test(name + ' uses the typed helpers and behaves as before with its options set and unset', async () => {
    const source = fs.readFileSync(path.join(modulesDir, name + '.js'), 'utf8');
    assert.doesNotMatch(source, /\breadOption\b/, name + ' still uses readOption');
    assert.match(source, TYPED_HELPER, name + ' uses no typed helper');
    const mod = await load('src/modules/' + name + '.js');
    const run = Object.values(mod)[0];
    for (const [label, options, expected] of cases) {
      assert.deepEqual(run(ITEMS, options ?? undefined), expected, name + ': ' + label);
    }
  });
}

test('no module in src/modules still uses the old option helper', () => {
  const files = fs.readdirSync(modulesDir).filter((file) => file.endsWith('.js'));
  assert.ok(files.length >= 40, 'the modules are still all there');
  const stale = files.filter((file) => /\breadOption\b/.test(fs.readFileSync(path.join(modulesDir, file), 'utf8')));
  assert.deepEqual(stale, []);
});
