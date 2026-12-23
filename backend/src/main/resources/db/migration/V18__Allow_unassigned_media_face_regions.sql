ALTER TABLE media_person_links
    DROP CONSTRAINT IF EXISTS chk_mpl_person_or_text;

ALTER TABLE media_person_links
    ADD CONSTRAINT chk_mpl_person_or_text
        CHECK (
            person_id IS NOT NULL
            OR person_text IS NOT NULL
            OR (face_x IS NOT NULL AND face_y IS NOT NULL AND face_width IS NOT NULL AND face_height IS NOT NULL)
        );
