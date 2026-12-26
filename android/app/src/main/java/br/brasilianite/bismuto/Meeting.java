package br.brasilianite.bismuto;

import org.bouncycastle.math.ec.rfc8032.Ed25519;
import org.json.JSONObject;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * O lado do celular no ponto de encontro (server/ponto.js), igual ao do computador (desktop/encontro.js): confere se quem
 * responde é mesmo o Bismuto de antes e acha o endereço novo quando o antigo some.
 */
final class Meeting {
    /** Busca um JSON. Lança se não conseguir. */
    interface Fetch { JSONObject get(String url) throws Exception; }

    /** Quem está num endereço, já conferido. */
    static final class Who {
        final String url, id;
        Who(String url, String id) { this.url = url; this.id = id; }
    }

    private final Fetch net;
    Meeting(Fetch net) { this.net = net; }

    static byte[] raw(String s) { return Base64.getUrlDecoder().decode(s); }

    static String idOf(byte[] pub) throws Exception {
        StringBuilder out = new StringBuilder();
        for (byte b : MessageDigest.getInstance("SHA-256").digest(pub)) out.append(String.format("%02x", b));
        return out.substring(0, 32);
    }

    static boolean signed(byte[] pub, String text, String sig) {
        try {
            byte[] s = raw(sig), t = text.getBytes(StandardCharsets.UTF_8);
            return pub.length == 32 && s.length == 64 && Ed25519.verify(s, 0, pub, 0, t, 0, t.length);
        } catch (RuntimeException e) { return false; }
    }

    static String origin(String url) {
        URI u = URI.create(url);
        return u.getScheme() + "://" + u.getRawAuthority();
    }

    /** O Bismuto em `base` (origem), ou null. Quem diz ter um id e não prova não é ninguém. */
    Who who(String base) {
        try {
            JSONObject c = net.get(base + "/api/config");
            String id = c.optString("id");
            if (!c.has("firebase") || !id.matches("[0-9a-f]{32}")) return null;
            byte[] r = new byte[24];
            new SecureRandom().nextBytes(r);
            String ask = Base64.getUrlEncoder().withoutPadding().encodeToString(r);
            JSONObject p = net.get(base + "/api/prova?c=" + ask);
            byte[] pub = raw(p.getString("pub"));
            String host = URI.create(base).getRawAuthority(); // a assinatura leva o endereço: repassada por outro site, não vale
            return id.equals(idOf(pub)) && signed(pub, "bismuto-prova|" + host + "|" + ask, p.getString("sig")) ? new Who(base, id) : null;
        } catch (Exception e) { return null; }
    }

    /** O cartão que o servidor entrega a quem tem conta, conferido. null se não for do Bismuto `id`. */
    static JSONObject card(JSONObject c, String id) {
        try {
            if (!id.equals(c.getString("id")) || !id.equals(idOf(raw(c.getString("pub")))) || raw(c.getString("key")).length != 32) return null;
            String doc = c.optString("doc"), project = c.optString("project"), by = c.optString("by");
            return new JSONObject().put("id", id).put("pub", c.getString("pub")).put("key", c.getString("key"))
                .put("doc", doc.matches("[\\w-]{1,128}") ? doc : "").put("project", project.matches("[a-z0-9-]{1,64}") ? project : "")
                .put("by", by.substring(0, Math.min(60, by.length())));
        } catch (Exception e) { return null; }
    }

    /** Abre o que está no ponto de encontro: { url, at }, ou null se não foi este Bismuto que escreveu. */
    static JSONObject unseal(JSONObject me, String text) {
        try {
            String[] p = text.split("\\.");
            if (p.length != 2 || !signed(raw(me.getString("pub")), "bismuto-ponto|" + me.getString("id") + "|" + p[0], p[1])) return null;
            byte[] b = raw(p[0]);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(raw(me.getString("key")), "AES"), new GCMParameterSpec(128, Arrays.copyOf(b, 12)));
            c.updateAAD(me.getString("id").getBytes(StandardCharsets.UTF_8));
            JSONObject o = new JSONObject(new String(c.doFinal(b, 12, b.length - 12), StandardCharsets.UTF_8));
            String url = o.getString("url");
            return url.startsWith("https://") ? new JSONObject().put("url", origin(url)).put("at", o.getLong("at")) : null;
        } catch (Exception e) { return null; }
    }

    /** O endereço que está no ponto de encontro agora, ou null. */
    JSONObject meet(JSONObject me) {
        if (me == null || me.optString("doc").isEmpty() || me.optString("project").isEmpty()) return null;
        try {
            JSONObject d = net.get("https://firestore.googleapis.com/v1/projects/" + me.getString("project") + "/databases/(default)/documents/pontos/" + me.getString("doc"));
            return unseal(me, d.getJSONObject("fields").getJSONObject("v").getString("stringValue"));
        } catch (Exception e) { return null; }
    }
}
