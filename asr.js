// asr.js — 讯飞语音听写（流式版）WebSocket 语音识别
// 免费 500次/天，需在讯飞开放平台注册获取 APPID/APIKey/APISecret
// 纯前端直连，凭证存 localStorage，不上传服务器

(function () {
  'use strict';

  const HOST = 'iat-api.xfyun.cn';
  const PATH = '/v2/iat';
  const WS_URL = 'wss://' + HOST + PATH;

  let ws = null;
  let audioContext = null;
  let processor = null;
  let mediaStream = null;
  let handlers = { onResult: null, onError: null, onEnd: null };
  let recording = false;

  // ===== 配置读写 =====
  function getConfig() {
    return {
      appId: localStorage.getItem('xf_appid') || '',
      apiKey: localStorage.getItem('xf_apikey') || '',
      apiSecret: localStorage.getItem('xf_apisecret') || '',
    };
  }

  function saveConfig(appId, apiKey, apiSecret) {
    localStorage.setItem('xf_appid', appId.trim());
    localStorage.setItem('xf_apikey', apiKey.trim());
    localStorage.setItem('xf_apisecret', apiSecret.trim());
  }

  function hasConfig() {
    const c = getConfig();
    return !!(c.appId && c.apiKey && c.apiSecret);
  }

  // ===== HMAC-SHA256 签名（Web Crypto API）=====
  async function makeAuthUrl(apiKey, apiSecret) {
    const date = new Date().toUTCString();
    const signatureOrigin = 'host: ' + HOST + '\n' + 'date: ' + date + '\n' + 'GET ' + PATH + ' HTTP/1.1';
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(apiSecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signatureOrigin));
    const signatureB64 = btoa(String.fromCharCode.apply(null, new Uint8Array(signature)));

    // 构造 authorization_origin 并再做一次 Base64 编码（关键！）
    const authorizationOrigin =
      'api_key="' + apiKey + '", algorithm="hmac-sha256", headers="host date request-line", signature="' + signatureB64 + '"';
    const authorization = btoa(authorizationOrigin);

    const url = WS_URL + '?' +
      'authorization=' + encodeURIComponent(authorization) +
      '&date=' + encodeURIComponent(date) +
      '&host=' + encodeURIComponent(HOST);
    return url;
  }

  // ===== ArrayBuffer 转 Base64 =====
  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  // ===== 音频采集（16k / 16bit / 单声道）=====
  async function setupAudio(onAudio) {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    const source = audioContext.createMediaStreamSource(mediaStream);

    // ScriptProcessorNode 采集 PCM（兼容性好）
    processor = audioContext.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = function (e) {
      const floatData = e.inputBuffer.getChannelData(0);
      const int16 = new Int16Array(floatData.length);
      for (let i = 0; i < floatData.length; i++) {
        const s = Math.max(-1, Math.min(1, floatData[i]));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }
      onAudio(int16.buffer);
    };
    source.connect(processor);
    processor.connect(audioContext.destination);
  }

  function cleanupAudio() {
    if (processor) { try { processor.disconnect(); } catch (e) {} processor = null; }
    if (audioContext) { try { audioContext.close(); } catch (e) {} audioContext = null; }
    if (mediaStream) { mediaStream.getTracks().forEach(function (t) { t.stop(); }); mediaStream = null; }
  }

  // ===== 主流程 =====
  function start(h) {
    handlers = h;
    const config = getConfig();
    if (!hasConfig()) {
      handlers.onError('未配置讯飞凭证，请先点右上角「设置」填写 APPID/APIKey/APISecret');
      return;
    }

    makeAuthUrl(config.apiKey, config.apiSecret).then(function (url) {
      ws = new WebSocket(url);

      ws.onopen = function () {
        // 发送开始帧（配置信息）
        const frame = {
          common: { app_id: config.appId },
          business: {
            language: 'zh_cn',
            domain: 'iat',
            accent: 'mandarin',
            engine_type: 'sms16k',  // 16k 采样率
            vad_eos: 3000,          // 静音3秒自动结束
            dwa: 'wpgs'             // 动态修正 + 词级切分
          },
          data: {
            status: 0,
            format: 'audio/L16;rate=16000',
            encoding: 'raw',
            audio: ''
          }
        };
        ws.send(JSON.stringify(frame));

        // 开始采集音频
        setupAudio(function (pcmBuffer) {
          if (ws && ws.readyState === WebSocket.OPEN) {
            // 音频帧：base64 编码后放入 JSON，status=1 表示中间帧
            const audioFrame = {
              data: {
                status: 1,
                format: 'audio/L16;rate=16000',
                encoding: 'raw',
                audio: arrayBufferToBase64(pcmBuffer)
              }
            };
            ws.send(JSON.stringify(audioFrame));
          }
        }).catch(function (e) {
          handlers.onError('无法访问麦克风：' + (e.name === 'NotAllowedError' ? '权限被拒绝' : e.message));
          stop();
        });
      };

      ws.onmessage = function (e) {
        const res = JSON.parse(e.data);
        if (res.code !== 0) {
          handlers.onError('讯飞返回错误码 ' + res.code + '：' + (res.message || ''));
          if (res.code === 10105) handlers.onError('鉴权失败，请检查 APISecret 是否复制完整（末尾无空格）');
          return;
        }
        // 提取识别文本
        if (res.data && res.data.result) {
          let text = '';
          res.data.result.ws.forEach(function (wsItem) {
            wsItem.cw.forEach(function (cw) { text += cw.w; });
          });
          if (text) handlers.onResult(text, true);
        }
        // 识别结束
        if (res.data && res.data.status === 2) {
          handlers.onEnd && handlers.onEnd();
        }
      };

      ws.onerror = function () {
        handlers.onError('讯飞连接失败，请检查网络或凭证');
        cleanupAudio();
      };

      ws.onclose = function () {
        cleanupAudio();
      };
    }).catch(function (e) {
      handlers.onError('签名失败：' + e.message);
    });
  }

  function stop() {
    // 发送结束帧
    if (ws && ws.readyState === WebSocket.OPEN) {
      const endFrame = {
        data: {
          status: 2,
          format: 'audio/L16;rate=16000',
          encoding: 'raw',
          audio: ''
        }
      };
      ws.send(JSON.stringify(endFrame));
    }
    cleanupAudio();
    setTimeout(function () {
      if (ws) { try { ws.close(); } catch (e) {} ws = null; }
    }, 500);
  }

  window.XFYUN = { start: start, stop: stop, getConfig: getConfig, saveConfig: saveConfig, hasConfig: hasConfig };
})();
