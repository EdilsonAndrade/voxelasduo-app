/**
 * Os bytes que o dublê entrega no lugar das imagens do serviço (EDI-160, T026).
 *
 * São JPEGs de verdade, de 64x64, gerados uma vez e colados aqui em base64. Ficam
 * neste módulo à parte só para `clienteFalso.ts` continuar legível.
 *
 * Por que bytes de verdade e não uma string qualquer: o painel monta um `data:` URL
 * e deixa o navegador decodificar. Com lixo no lugar do JPEG, a `<img>` falharia
 * calada e o modo offline não provaria nada — que é exatamente o que ele existe
 * para provar (FR-010).
 *
 * As três cenas têm cores diferentes e um número desenhado, e a de medidas tem as
 * linhas de cota, para dar para ver a olho nu que o painel ordenou certo.
 */

/** Uma cena por cor, na ordem das posições 0, 1 e 2. */
export const CENAS_DO_DUBLE: readonly string[] = [
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJi" +
    "k0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7" +
    "Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAA" +
    "AAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0Kx" +
    "wRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhI" +
    "WGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP0" +
    "9fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAx" +
    "EEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RV" +
    "VldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyM" +
    "nK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDFooorcyCiiigAooooAKKKKACiiigA" +
    "ooq3cWUcOnW12lyJTO7oyhCNhUIcZPX747du9AFSiiigAooooAKKKKACp3ut+nw2mzHlSySbs9dwQYx7bP1qCi" +
    "gAooooAKKKKACiiigAooooAKKKKACiiigD/9k=",
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJi" +
    "k0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7" +
    "Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAA" +
    "AAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0Kx" +
    "wRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhI" +
    "WGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP0" +
    "9fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAx" +
    "EEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RV" +
    "VldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyM" +
    "nK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDBooornNwooooAKKKKACiiigAooooA" +
    "KKKvT2EUen/aornzSroki7MAFlLfKc84wQeBg460AUaKKKACiiigAooooAKvXt7b3FpBBBbywiEYwZgykn7zY2" +
    "g5JxznoAOwqjRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQB//Z",
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJi" +
    "k0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7" +
    "Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAA" +
    "AAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0Kx" +
    "wRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhI" +
    "WGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP0" +
    "9fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAx" +
    "EEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RV" +
    "VldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyM" +
    "nK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDEoooqDlCiiigAooooAKKKKACiiigA" +
    "ooq/c6akOnJexztIrSCP5otgY4JJQ5+YDGDwOo9aBlCiiigQUUUUAFFFFABV66v4ZrVoILXyBJKJZPn3DcAR8o" +
    "wNo+Y8c9vSqNFAwooooEFFFFABRRRQAUUUUAFFFFABRRRQB//Z",
];

/** A imagem com as medidas desenhadas. */
export const MEDIDAS_DO_DUBLE =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJi" +
  "k0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7" +
  "Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAA" +
  "AAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0Kx" +
  "wRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhI" +
  "WGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP0" +
  "9fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAx" +
  "EEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RV" +
  "VldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyM" +
  "nK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD06iisHwrqV5qX9s/a5vM+y6tPbw/K" +
  "BtjXbtHA56nk81IzeooooAKKKKACiiigArl/A3/Mxf8AYduf/Za6iuX8Df8AMxf9h25/9loA6iiis5vEGlrG8h" +
  "uG2oVGfKf5tzBAV4+YbiBlcjmgDRoqjZazYahN5NtMzPtLYaJ04Bw33gOQSAR1B64q9QAUUUUAFcv4G/5mL/sO" +
  "3P8A7LXUVy/gb/mYv+w7c/8AstAHUVjRaFOljDYvfhre2aDyFEABCxSK4DHPJwgXIwO+DWzRQBmWejfZLyK48/" +
  "f5f2r5dmM+dMsnr22498546Vp0UUAFFFFABXn3hzxl4Z0f+1ftGtRN9t1Ka7j8u3mOEfGAcoOeP/r16DRQBy//" +
  "AAsrwh/0F/8AyWl/+Jo/4WV4Q/6C/wD5LS//ABNdRRQBy/8Awsrwh/0F/wDyWl/+Jo/4WV4Q/wCgv/5LS/8AxN" +
  "dRRQBy/wDwsrwh/wBBf/yWl/8Aia6O1uYb20hu7d98M8ayRtgjcpGQcHnoalooA//Z";
