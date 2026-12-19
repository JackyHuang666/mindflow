/*!
 * 世界樹模型（models/world_tree.glb）的地面碰撞格：模型座標、每格 0.5 m、100×100（x、z 都是 −25～25）。
 * bits：1＝岩石、樹根、柱子等不能走的格子（第 k 格＝第 k>>3 個位元組的第 (k&7) 位元，k＝列 j×100＋欄 i，z 由 −25 往 +25）。
 * 由模型離線計算（從 y 9 往下打，地面高度超過 1.2 m 或頭頂 1.9 m 內有東西就算擋），正面（+Z）入口通道 |x|≤1.5、z 7.5～18.5 留空。
 * 坡道：入口外側階梯、門廊平台、門內斜坡（模型座標的高度；島面＝0.75）。
 */
window.MFWorldTreeData = {
  n: 100, cell: 0.5, half: 25,
  bits: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAADwAAAAAAAAAAAAAAAAHwAAAAAAAAAAAAAA4AMAAAAAAAAAAAAAAP4AAAAAAAAAAAAAAMAfAAAAAAAAAAAA8AD8AwDAAQAAAAAA8B+APwAA/wAAAAAAgP8D+AMA+B8AAAAAAPh/AD8AwP8DAAAAAID/D/ABAP4/AAAAAAD+fwACAOD/BwAAAADw//8BAGD+/wAAAACA//8f4Af+/x8AAAAA/P////////8BAAAAwP////////8fAAAAAPz/////////AQAAAMD/////////HwAAAAD8/////////wAAAADg/////////38AAAAA//////////9vAAAA////////////DwAA+P///////////wEAwP//////z////z8AAPz////vf/7///8DAMD/////tOH///8/AAD8////Dxn+////AwCA////9wDg/f//PwAA+P//Hw4AD////wEAwP///wEAAPD//x8AAPz//x8AAAD///8DAMD///8DAADw//8/AID///8HAAAA/P//AwD8//9/AAAAwP///wHA////DwAAAP7//z8A/v//fwAAAMD///8H4P///wMAAAD4//9/AP7//z8AAACA////D+D///8BAAAA8P//fwD+//8fAAAAAP///wfg////AQAAAPD//38A/v//DwAAAAD///8HwP///wAAAADg//8/APD//w8AAAAA/v//AID///8AAAAA4P//HwD8//8PAAAAAP7//wfg////AAAAAOD//38A/v//HwAAAAD///8H4P///wEAAADw//9/AP7//x8AAAAA////B+D///8DAAAA+P//fwD+//8/AAAAgP///wfg////BwAAAPz//z8A/P///wAAAOD///8DwP///wcAAAD8//8HAOD///8AAAD4//8/AAD8//8fAACA////AwDA////AQAA+P//PwAA/P//DwIA7P///wEAgP///2MA4P///x8AAPj//38PAP7///8DAMD/////AOD///8/AAD8////DwD/////AwCA/////wX+////PwAA+P///3/g/////wEAgP////8H/v///x8AAPD///9/4P////8AAADw////B/7//38EAAAA/P//f+D///8DAAAAwP///wf+//8fAAAAAPz//3/g////AQAAAMD//78H/v//HwAAAAD8//9x4P///wEAAACA//+PB57//x8AAAAA+P/veOD5//8AAAAAAP//gAE67/8PAAAAAMD/DxyAA/4fAAAAAAD4f8ABMOD/AwAAAACA/wMIAAH4PwAAAAAA8D8AAACA/wEAAAAAAPYAAAAA4A8AAAAAAAAHAAAAAA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
  base: 0.75,                     // 底盤頂面（模型座標）＝島面
  top: 6.6,                       // 一樓天花板以下才算碰撞
  ramps: [                        // [中心 z, 長度, 起點高度（z 小的一端）, 終點高度]，寬 3 m、x＝0
    [16.5, 4, 1.8, 0.75],
    [12.5, 4, 1.8, 1.8],
    [9.0, 3, 0.75, 1.8]
  ],
  door: [0, 4]                    // 中庭（樹心光門前）
};
