"""Read embedded PNG, JPEG and KTX2 dimensions without decoding pixels."""
from struct import unpack_from


def imageDimensions(payload):
    if payload[:8] == b'\x89PNG\r\n\x1a\n':
        return unpack_from('>II', payload, 16)
    if payload[:12] == b'\xabKTX 20\xbb\r\n\x1a\n':
        return unpack_from('<II', payload, 20)
    if payload[:2] == b'\xff\xd8':
        offset = 2

        while offset < len(payload):
            if payload[offset] == 255:
                offset += 1
            else:
                marker = payload[offset]
                offset += 1
                if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                    pass
                elif marker in (0xD9, 0xDA):
                    break
                else:
                    length = unpack_from('>H', payload, offset)[0]

                    if length >= 2 and offset + length <= len(payload):
                        if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                            height, width = unpack_from('>HH', payload, offset + 3)

                            return width, height
                        offset += length
                    else:
                        raise ValueError('Invalid JPEG segment')
    raise ValueError('Expected embedded PNG, JPEG or KTX2 image')
