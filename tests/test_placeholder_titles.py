import unittest

from ats_scraper import is_placeholder_title


class PlaceholderTitles(unittest.TestCase):
    def test_forms_and_pools_are_dropped(self):
        for t in [
            "General Application", "Open Application - Germany", "Join Our Talent Network!",
            "Talent Community", "HERCULES Proposal Submission Form", "Don’t See Your Role?",
            "Expression of Interest: SMB & Commercial Account Executive", "Design Talent Pool",
            "Customs Specialist - Join Our Talent Community", "Engineering Resume Submission",
            "(2027 Talent Pool) Software Engineer, AI/ML Infrastructure", "Introduce Yourself",
            "Don't see a fit? Fill out a general application!", "Doctors - open applications",
        ]:
            self.assertTrue(is_placeholder_title(t), t)

    def test_real_jobs_are_kept(self):
        for t in [
            "Senior Proposal Manager", "Proposal Coordinator", "Short Form Content Manager",
            "Software Engineer, Form Now", "Referral Support Advocate (Contract)",
            "Evergreen Solutions Architect", "Director, Talent Network - Private Equity and Private Credit",
            "General Manager - London", "Senior Software Engineer", "Open Source Engineer",
            "Head of Talent Acquisition", "Recruiter, Talent Community Manager",
        ]:
            self.assertFalse(is_placeholder_title(t), t)


if __name__ == "__main__":
    unittest.main()
